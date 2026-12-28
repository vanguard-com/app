"""Inspect the built unsigned Release archive, not just the source Info.plist."""

import hashlib
import pathlib
import plistlib
import json
import sys

archive = pathlib.Path(sys.argv[1])
app = archive / 'Products/Applications/llumi.app'
with (app / 'Info.plist').open('rb') as file:
    plist = plistlib.load(file)
assert plist['CFBundleIdentifier'] == 'com.vanguard.lumi'
assert plist['CFBundleDisplayName'] == 'llumi'
scenes = plist.get('UIApplicationSceneManifest')
assert scenes, 'Missing scene manifest. Apps linked with the iOS 27 SDK can abort before JS starts.'
assert scenes['UIApplicationSupportsMultipleScenes'] is False
roles = scenes['UISceneConfigurations']['UIWindowSceneSessionRoleApplication']
assert len(roles) == 1 and roles[0]['UISceneDelegateClassName'] == 'EXExpoAppSceneDelegate'
print('Verified iOS scene configuration and Expo scene delegate.')
assert plist['CFBundleShortVersionString'] == '2.2'
assert tuple(map(int, plist['MinimumOSVersion'].split('.'))) >= (16, 4)
assert not plist.get('NSLocalNetworkUsageDescription')
assert not plist.get('NSBonjourServices')
assert not plist.get('NSAppTransportSecurity', {}).get('NSAllowsArbitraryLoads')
assert not plist.get('NSAppTransportSecurity', {}).get('NSAllowsLocalNetworking')
assert 'audio' not in plist.get('UIBackgroundModes', [])
assert not any(s.startswith('exp+') for e in plist.get('CFBundleURLTypes', []) for s in e.get('CFBundleURLSchemes', []))
for key in ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription',
            'NSSpeechRecognitionUsageDescription', 'NSPhotoLibraryAddUsageDescription',
            'NSMotionUsageDescription', 'NSPhotoLibraryUsageDescription']:
    assert len(plist[key]) > 10, key
assert (app / 'main.jsbundle').is_file(), 'Release JavaScript bundle missing'
models = json.loads(pathlib.Path('assets/models/mediapipe.json').read_text())
for name in ('dfine-l', 'dfine-s', 'dfine-rooms', 'face-looks', 'face-emotions'):
    models['files'].append({'name': f'{name}.tflite',
                            **json.loads(pathlib.Path(f'assets/models/{name}.json').read_text())})
scene = json.loads(pathlib.Path('assets/models/scene-models.json').read_text())['standard']
models['files'].extend(scene['files'])


def digest(path):
    value = hashlib.sha256()
    with path.open('rb') as source:
        while block := source.read(1 << 22):
            value.update(block)
    return value.hexdigest()


for model in models['files']:
    assert any(digest(p) == model['sha256']
               for p in app.rglob(model['name'])), f"Missing or corrupt {model['name']}"
# The app reads the scene model from the top of the bundle.
assert all((app / f['name']).is_file() for f in scene['files'])
print('MediaPipe, object and scene models verified in the iOS app.')
with (app / 'PrivacyInfo.xcprivacy').open('rb') as file:
    privacy = plistlib.load(file)
assert privacy['NSPrivacyTracking'] is False
reasons = {item['NSPrivacyAccessedAPIType']: item['NSPrivacyAccessedAPITypeReasons']
           for item in privacy['NSPrivacyAccessedAPITypes']}
for category in ['UserDefaults', 'FileTimestamp', 'DiskSpace', 'SystemBootTime']:
    assert reasons['NSPrivacyAccessedAPICategory' + category], category
assert not any(p.name.startswith(('EXDevLauncher', 'EXDevMenu')) for p in app.rglob('*.bundle'))
manifests = {}
for source in sorted(app.rglob('PrivacyInfo.xcprivacy')):
    with source.open('rb') as file:
        manifests[str(source.relative_to(app))] = plistlib.load(file)
(archive.parent / 'ios-privacy-manifests.json').write_text(json.dumps(manifests, indent=2) + '\n')
print(f'Exported {len(manifests)} app/SDK privacy manifests for release review.')
print('Unsigned iOS Release archive: permissions, privacy reasons and bundled JavaScript passed.')
print('Apple signing, upload validation and final privacy labels remain owner release steps.')
