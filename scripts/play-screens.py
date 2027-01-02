"""Takes the Google Play screenshots on the emulator that check-android-launch.py has just used.

Play wants at least 2 phone pictures with the long side at most twice the short side, so the screen is resized.
"""
import base64, importlib.util, io, pathlib, subprocess, time

from PIL import Image

spec = importlib.util.spec_from_file_location("launch", pathlib.Path(__file__).with_name("check-android-launch.py"))
launch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launch)
shell, tap, nodes = launch.shell, launch.tap, launch.nodes
SIZES = {"phone": ("1080x1920", "420"), "tablet-7": ("1200x1920", "300"), "tablet-10": ("1600x2560", "300")}


def wait_for(ids, tries=15):
    for _ in range(tries):
        found = {n.get("resource-id", "").split("/")[-1] for n in nodes()} & ids
        if found:
            return found
        time.sleep(2)
    raise SystemExit(f"never saw {ids}")


def open_app():
    shell("am", "force-stop", launch.APP)
    shell("am", "start", "-W", "-n", f"{launch.APP}/.MainActivity")


# A fresh start, so the launch test's recording does not open Review.
shell("pm", "clear", launch.APP)
for permission in ("CAMERA", "RECORD_AUDIO", "POST_NOTIFICATIONS"):
    shell("pm", "grant", launch.APP, f"android.permission.{permission}", check=False)
open_app()
for _ in range(12):
    if "welcome-start" in {n.get("resource-id", "").split("/")[-1] for n in nodes()}:
        break
    tap({"permission-next", "permission_allow_foreground_only_button", "permission_allow_button"})
    time.sleep(3)
for form, (size, density) in SIZES.items():
    folder = pathlib.Path("shots/play") / form
    folder.mkdir(parents=True, exist_ok=True)
    shell("wm", "size", size)
    shell("wm", "density", density)
    time.sleep(3)

    def keep(name):
        time.sleep(4)
        with open(folder / f"{name}.png", "wb") as out:
            subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=out, timeout=60, check=True)
        picture = Image.open(folder / f"{name}.png").convert("RGB")
        picture.save(folder / f"{name}.png")  # Play takes no transparency.
        small, data = picture.copy(), io.BytesIO()
        small.thumbnail((360, 640))
        small.save(data, "JPEG", quality=50)
        print("PLAY", f"{form}/{name}", picture.size, base64.b64encode(data.getvalue()).decode(), flush=True)

    open_app()
    wait_for({"welcome-start"})
    keep("1-home")
    tap({"welcome-start"})
    wait_for({"tutorial-next"})
    keep("2-tutorial")
    open_app()
    wait_for({"welcome-settings"})
    tap({"welcome-settings"})
    wait_for({"setting-permissions"})
    keep("3-settings")
    open_app()
    wait_for({"welcome-skip"})
    tap({"welcome-skip"})
    wait_for({"camera-mode-framing"})
    time.sleep(8)
    keep("4-camera")
