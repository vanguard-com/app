"""Check the merged release manifest and all shipped arm64 ELF load alignments."""

import argparse
import hashlib
import json
import pathlib
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

if not __debug__:
    sys.exit('Run without Python optimization so validation checks cannot be skipped.')

android = '{http://schemas.android.com/apk/res/android}'
if sys.argv[1:2] == ['--play-aab']:
    cli = argparse.ArgumentParser(description='Validate a signed EAS Android App Bundle.')
    cli.add_argument('--play-aab', required=True, type=pathlib.Path)
    cli.add_argument('--bundletool', required=True, type=pathlib.Path)
    cli.add_argument('--upload-sha256', required=True)
    cli.add_argument('--version-code', required=True, type=int)
    args = cli.parse_args()
    scripts = pathlib.Path(__file__).resolve().parent
    subprocess.run(['java', scripts / 'CheckPlaySigner.java', args.play_aab, args.upload_sha256],
                   check=True)
    tool = ['java', '-jar', args.bundletool]
    bundle_flag = f'--bundle={args.play_aab}'
    subprocess.run([*tool, 'validate', bundle_flag], check=True, stdout=subprocess.DEVNULL)
    config = json.loads(subprocess.check_output([*tool, 'dump', 'config', bundle_flag]))
    native = config['optimizations']['uncompressNativeLibraries']
    assert native['enabled'] and native['alignment'] == 'PAGE_ALIGNMENT_16K', native
    manifest = ET.fromstring(subprocess.check_output([*tool, 'dump', 'manifest', bundle_flag]))
    version = json.loads((scripts.parent / 'app.json').read_text())['expo']['version']
    assert manifest.attrib[android + 'versionName'] == version, 'Unexpected version name'
    assert int(manifest.attrib[android + 'versionCode']) == args.version_code, 'Wrong version code'
    archives = [args.play_aab]
else:
    manifest_path, apk_path, aab_path = map(pathlib.Path, sys.argv[1:])
    manifest = ET.parse(manifest_path).getroot()
    archives = [apk_path, aab_path]

def digest(bundle, entry):
    value = hashlib.sha256()
    with bundle.open(entry) as source:
        while block := source.read(1 << 22):
            value.update(block)
    return value.hexdigest()


assert manifest.attrib['package'] == 'com.vanguard.lumi'
app = manifest.find('application')
assert app is not None
assert app.attrib.get(android + 'debuggable', 'false') == 'false'
assert app.attrib.get(android + 'usesCleartextTraffic') == 'false'
assert app.attrib.get(android + 'allowBackup') == 'false'
permissions = {p.attrib[android + 'name'] for p in manifest.findall('uses-permission')}
for forbidden in ['ACTIVITY_RECOGNITION', 'READ_PHONE_STATE', 'SYSTEM_ALERT_WINDOW', 'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO',
                  'READ_MEDIA_AUDIO', 'READ_EXTERNAL_STORAGE', 'ACCESS_MEDIA_LOCATION',
                  'READ_MEDIA_VISUAL_USER_SELECTED', 'com.google.android.gms.permission.AD_ID']:
    name = forbidden if '.' in forbidden else 'android.permission.' + forbidden
    assert name not in permissions, f'Unexpected permission: {name}'
assert not manifest.findall(".//data[@" + android + "scheme='exp+lumi']")
sdk = manifest.find('uses-sdk')
assert sdk is not None
assert int(sdk.attrib[android + 'minSdkVersion']) == 29
assert int(sdk.attrib[android + 'targetSdkVersion']) >= 36
models = json.loads(pathlib.Path('assets/models/mediapipe.json').read_text())
for name in ('dfine-l', 'dfine-s', 'dfine-rooms', 'face-looks', 'face-emotions'):
    models['files'].append({'name': f'{name}.tflite',
                            **json.loads(pathlib.Path(f'assets/models/{name}.json').read_text())})
scene = json.loads(pathlib.Path('assets/models/scene-models.json').read_text())['standard']
models['files'].extend(scene['files'])
# Google Play refuses a main part over 200 MB to download. The asset pack has its own, larger limit.
with zipfile.ZipFile(archives[-1]) as bundle:
    main = sum(e.compress_size for e in bundle.infolist() if e.filename.startswith('base/')) / 1e6
    assert any(n.startswith('model_pack/assets/') for n in bundle.namelist()), 'The model asset pack is missing'
    assert 0 < main < 190, f'Main part is {main:.0f} MB, too close to the 200 MB limit'
    print(f'Main part of the bundle: {main:.0f} MB compressed.')
for archive in archives:
    with zipfile.ZipFile(archive) as bundle:
        # Android resource names can be rewritten during packaging.
        for model in models['files']:
            assert any(digest(bundle, entry) == model['sha256']
                       for entry in bundle.infolist() if entry.file_size == model['bytes']), (
                f"Missing or corrupt {model['name']} in {archive}")
        print(f'MediaPipe and object models verified in {archive}.')
        libraries = [n for n in bundle.namelist() if '/arm64-v8a/' in n and n.endswith('.so')]
        assert libraries, f'No arm64 libraries in {archive}'
        for name in libraries:
            data = bundle.read(name)
            assert data[:5] == b'\x7fELF\x02', name
            assert data[5] == 1, f'Expected little-endian ELF: {name}'
            assert struct.unpack_from('<H', data, 18)[0] == 183, f'Expected AArch64: {name}'
            offset = struct.unpack_from('<Q', data, 32)[0]
            entry_size, count = struct.unpack_from('<HH', data, 54)
            loads = 0
            for i in range(count):
                header = offset + i * entry_size
                if struct.unpack_from('<I', data, header)[0] == 1:  # PT_LOAD
                    loads += 1
                    file_offset, address = struct.unpack_from('<QQ', data, header + 8)
                    assert (address - file_offset) % 16384 == 0, f'Unaligned PT_LOAD: {name}'
                    align = struct.unpack_from('<Q', data, header + 48)[0]
                    assert align >= 16384, f'{name}: segment alignment {align} is below 16 KB'
            assert loads, f'No loadable segments: {name}'
        print(f'{archive.name}: {len(libraries)} arm64 libraries have 16 KB ELF alignment')
if len(archives) == 1:
    print(f'Validated signed {version} ({args.version_code}) for {manifest.attrib["package"]}.')
else:
    print('Merged Android manifest passed. CI artifacts use a test key; do not submit them to Play.')
