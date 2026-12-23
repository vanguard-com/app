"""Check the generated Swift entry point and its matching scene manifest."""
import pathlib
import plistlib
import re

app = pathlib.Path('ios/llumi')
info = plistlib.loads((app / 'Info.plist').read_bytes())
scene = info.get('UIApplicationSceneManifest')
assert scene, 'Missing scene support. iOS 27 SDK apps can abort before JavaScript starts.'
assert scene['UIApplicationSupportsMultipleScenes'] is False
roles = scene['UISceneConfigurations']['UIWindowSceneSessionRoleApplication']
assert len(roles) == 1 and roles[0]['UISceneDelegateClassName'] == 'EXExpoAppSceneDelegate'
swift = (app / 'AppDelegate.swift').read_text()
assert 'ExpoReactNativeFactoryProvider' in swift
assert re.search(r'reactNativeFactory\s*=\s*factory', swift)
assert 'factory.startReactNative(' not in swift and 'window = UIWindow(' not in swift
print('Expo scene owns the window and has a React Native factory.')
