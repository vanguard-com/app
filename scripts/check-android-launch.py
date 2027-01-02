"""Opens the release APK on an emulator, uses every camera mode and fails if the app crashes or a model does not load.

Usage: python3 scripts/check-android-launch.py app.apk. Run it only on a fresh emulator that nothing else uses.
Needs the uiautomator2 package: Android's own "uiautomator dump" waits for a still screen, and the camera never is.
"""
import os, re, subprocess, sys, tempfile, time, xml.etree.ElementTree as ET, zipfile

import uiautomator2

APP = "com.vanguard.lumi"
MODES = ("background", "feedback", "lighting", "framing")
FAILED = re.compile(r"unavailable|check paused|not work", re.I)


def adb(*args, check=True):
    return subprocess.run(["adb", *args], check=check, capture_output=True, text=True, timeout=600).stdout


def shell(*args, check=True):
    return adb("shell", *args, check=check).strip()


def nodes():
    try:
        return list(ET.fromstring(uiautomator2.connect().dump_hierarchy().encode()).iter("node"))
    except Exception as error:
        print("screen not read:", str(error)[:200], flush=True)
        return []


def tap(ids, seen=None):
    for node in seen if seen is not None else nodes():
        name = node.get("resource-id", "")
        if name in ids or name.split("/")[-1] in ids:
            a, b, c, d = map(int, re.findall(r"\d+", node.get("bounds")))
            shell("input", "tap", str((a + c) // 2), str((b + d) // 2))
            return name
    return None


def words(seen):
    return " | ".join(dict.fromkeys(t for n in seen for t in (n.get("text"), n.get("content-desc")) if t))


def pid():
    return shell("pidof", APP, check=False)


def install(apk):
    adb("install", "--no-incremental", "-g", apk)
    if shell("getprop", "ro.product.cpu.abi") != "x86_64":
        return
    # The APK holds ARM code only. Unpack it where the emulator's ARM translation looks for it.
    adb("root")
    # The connection restarts here, and answers from the old one can still arrive for a moment.
    for _ in range(20):
        time.sleep(2)
        if adb("shell", "id", "-u", check=False).strip() == "0":
            break
    base = re.search(r"package:(/data/app/\S+)/base\.apk", shell("pm", "path", APP)).group(1)
    there = shell("ls", "-la", f"{base}/lib/arm64", check=False)
    print("libraries already unpacked:", there.count(".so"), "user", shell("id", "-u", check=False), flush=True)
    if there.count(".so") > 5:
        return
    with tempfile.TemporaryDirectory() as folder, zipfile.ZipFile(apk) as z:
        for name in z.namelist():
            if name.startswith("lib/arm64-v8a/"):
                with open(os.path.join(folder, os.path.basename(name)), "wb") as out:
                    out.write(z.read(name))
        shell("mkdir", "-p", f"{base}/lib/arm64")
        for attempt in range(3):
            done = subprocess.run(["adb", "push", f"{folder}/.", f"{base}/lib/arm64/"], capture_output=True, text=True)
            if done.returncode == 0:
                break
            print("copy failed:", (done.stdout + done.stderr)[-300:], flush=True)
            time.sleep(5)
        else:
            sys.exit("the emulator did not take the app's libraries")
    shell("restorecon", "-R", f"{base}/lib")


def main():
    problems = []
    os.makedirs("shots", exist_ok=True)

    def shot(name):
        with open(f"shots/{name}.png", "wb") as out:
            subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=out, timeout=60)
        if os.environ.get("PRINT_SHOTS"):
            from PIL import Image
            import base64, io
            small, data = Image.open(f"shots/{name}.png").convert("RGB"), io.BytesIO()
            small.thumbnail((400, 800))
            small.save(data, "JPEG", quality=45)
            print("SHOT", name, base64.b64encode(data.getvalue()).decode(), flush=True)

    install(sys.argv[1])
    # A slow emulator shows "Pixel Launcher isn't responding" over the app, which hides it from this check.
    shell("settings", "put", "global", "hide_error_dialogs", "1")
    adb("logcat", "-c")
    shell("am", "start", "-W", "-n", f"{APP}/.MainActivity")
    steps = {"camera-shutter", "camera-bar", "camera-mode-feedback"}
    for _ in range(20):
        seen = nodes()
        if any(n.get("resource-id") in steps for n in seen):
            break
        hit = tap({"welcome-skip", "tutorial-camera", "permission-next", "tutorial-next",
                   "permission_allow_foreground_only_button", "permission_allow_button", "aerr_wait"}, seen)
        print("step", hit, "|", words([n for n in seen if n.get("package") == APP])[:160], flush=True)
        time.sleep(3)
    else:
        problems.append("camera screen never opened")
    first = pid()
    keep_going = bool(os.environ.get("KEEP_GOING"))

    def alive(where):
        nonlocal first
        now = pid()
        if now != first:
            problems.append(f"app stopped {where}")
            print("app stopped", where, flush=True)
            first = now
            if not now:
                shell("am", "start", "-W", "-n", f"{APP}/.MainActivity", check=False)
                time.sleep(8)
                first = pid()

    def watch(mode, name, samples):
        bad = []
        for _ in range(samples):
            time.sleep(5)
            text = words([n for n in nodes() if n.get("package") == APP])
            print(name, pid(), "|", text[:200], flush=True)
            bad.append(not text or bool(FAILED.search(text)))
        shot(name)
        alive(f"in {name}")
        # One short pause can recover on a slow emulator. A model that never loads fails nearly every time.
        if bad[-1] or sum(bad) > samples // 3:
            problems.append(f"{name}: {text[:200]}")

    for mode in MODES:
        if problems and not keep_going:
            break
        tap({f"camera-mode-{mode}"})
        watch(mode, mode, 6)
        if mode == "background":
            # Loading proves little. The translated models need up to a minute for one answer here.
            began = time.time()
            for _ in range(36):
                text = words([n for n in nodes() if n.get("package") == APP])
                if re.search("In view:|Background is not clear|Your face covers", text):
                    break
                time.sleep(5)
            else:
                shot("background-late")
                problems.append(f"background never gave an answer: {text[:200]}")
            print("background answer |", int(time.time() - began), "s |", text[:200], flush=True)
        used = re.search(r"TOTAL PSS:\s+(\d+)", shell("dumpsys", "meminfo", APP, check=False))
        print(f"memory in {mode}: {int(used[1]) // 1024 if used else '?'} MB", flush=True)
    if not problems or keep_going:
        for _ in range(4):
            for mode in MODES:
                tap({f"camera-mode-{mode}"})
        time.sleep(10)
        alive("while switching modes quickly")
        tap({"camera-flip"})
        time.sleep(4)
        for mode in ("background", "feedback"):
            tap({f"camera-mode-{mode}"})
            watch(mode, f"{mode}-flipped", 3)
        tap({"camera-record", "camera-shutter"})
        time.sleep(12)
        shot("recording")
        alive("while recording")
        tap({"camera-record", "camera-shutter"})
        time.sleep(8)
        alive("after recording")
    shot("end")
    with open("shots/logcat.txt", "w") as out:
        out.write(adb("logcat", "-d", check=False))
    lines = open("shots/logcat.txt", errors="replace").read().splitlines()
    mine = re.compile(rf"^\S+ \S+ +{first or '-'} +\d+ [IWEF] |lowmemorykiller|has died|am_crash|ANR in|{APP}.*(kill|crash)", re.I)
    print("\n".join(line[:300] for line in lines if mine.search(line) and "ViewManager" not in line)[-16000:])
    crash = adb("logcat", "-b", "crash", "-d", check=False)
    print(crash[-6000:])
    print("memory", shell("dumpsys", "meminfo", APP, check=False)[-1800:])
    if problems:
        sys.exit("FAILED\n" + "\n".join(problems))
    print("All camera modes opened, models loaded and the app kept running.")


if __name__ == "__main__":
    main()
