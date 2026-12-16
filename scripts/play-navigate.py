"""Walk through real Android controls. Keep screenshots only on verified screens."""
from pathlib import Path
import re
import subprocess
import sys
import time
from xml.etree import ElementTree

form = sys.argv[1]


def adb(*args):
    return subprocess.check_output(['adb', *args], timeout=30)


def find(label):
    visible = []
    for _ in range(6):
        time.sleep(0.65)
        dump = adb('shell', 'uiautomator', 'dump', '/sdcard/lumi.xml')
        if b'dumped' not in dump:
            continue
        tree = ElementTree.fromstring(adb('exec-out', 'cat', '/sdcard/lumi.xml'))
        visible = []
        for node in tree.iter('node'):
            if node.get('package') != 'com.vanguard.lumi':
                continue
            values = [node.get(k, '') for k in ['text', 'content-desc', 'resource-id']]
            visible.extend(v for v in values if v)
            if any(v == label or v.startswith(label + ',') for v in values):
                return [int(n) for n in re.findall(r'\d+', node.get('bounds'))]
    Path(f"shots/{form}-diagnostic.png").write_bytes(adb("exec-out", "screencap", "-p"))
    raise RuntimeError(f'Missing {label} on {form}: {visible}')


def tap(label):
    x, y, right, bottom = find(label)
    adb('shell', 'input', 'tap', str((x + right) // 2), str((y + bottom) // 2))


def capture(name, label):
    find(label)
    png = adb('exec-out', 'screencap', '-p')
    if not png.startswith(b'\x89PNG'):
        raise ValueError('Invalid screenshot')
    Path(f'shots/{form}-{name}.png').write_bytes(png)
    print(form, name, flush=True)


time.sleep(10)
capture('welcome', 'Learn the controls')
tap('Learn the controls')
for name, title in [('controls', 'Camera controls'), ('framing', 'Framing mode'),
                    ('lighting', 'Lighting mode'), ('feedback', 'Feedback mode')]:
    capture(name, title)
    tap('Continue')
capture('background', 'Background mode')
tap('Set up access')
for _ in range(3):
    tap('Skip')
tap('Practise the controls')
capture('practice', 'Practice the controls')
tap('Open camera')
tap('Subject: My face')
capture('subject', 'Subject setup')
tap('Settings')
capture('settings', 'Sound and speech')
tap('Camera and recording')
capture('recording', 'Framing preferences')
tap('Framing preferences')
capture('framing-settings', 'Framing preferences')
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
time.sleep(1)
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
tap('Sound and speech')
capture('sound', 'Sound and speech')
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
tap('Live feedback')
tap('Choose feedback types')
capture('feedback-types', 'Choose feedback types')
