"""Temporary: adds log lines to find out why the camera page does not open in the emulator."""
import re


def edit(path, *pairs):
    text = open(path).read()
    for old, new in pairs:
        assert old in text, (path, old)
        text = text.replace(old, new, 1)
    open(path, "w").write(text)


edit("src/features/onboarding/navigation.ts",
     ("  if (VisionCamera", "  console.log('TRACE finish', VisionCamera.cameraPermissionStatus);\n  if (VisionCamera"),
     ("    router.replace('/camera');", "    router.replace('/camera');\n    console.log('TRACE replaced');"))
edit("app/camera.tsx",
     ("const MODE_ICONS", "console.log('TRACE camera module');\nconst MODE_ICONS"),
     ("  const { colors, typography, spacing, layout } = useTheme('dark');",
      "  console.log('TRACE camera render');\n  useEffect(() => {\n    console.log('TRACE camera mounted');\n    return () => console.log('TRACE camera gone', new Error().stack);\n  }, []);\n  const { colors, typography, spacing, layout } = useTheme('dark');"),
     ("  return (\n    <View", "  console.log('TRACE camera rendered');\n  return (\n    <View"))
edit("node_modules/expo-router/build/global-state/routingQueue.js",
     ("            if (ref.current) {", "            console.log('TRACE queue', !!ref.current, JSON.stringify(action).slice(0, 200));\n            if (ref.current) {"),
     ("                    if (action) {", "                    console.log('TRACE action', JSON.stringify(action)?.slice(0, 400), JSON.stringify(ref.current.getRootState()).slice(0, 900));\n                    if (action) {"))
edit("app/_layout.tsx",
     ("applyAudioSession();", "applyAudioSession();\nconst old = (globalThis as any).ErrorUtils?.getGlobalHandler?.();\n(globalThis as any).ErrorUtils?.setGlobalHandler?.((e: any, f: any) => {\n  console.log('TRACE error', f, String(e), e?.stack);\n  old?.(e, f);\n});"))
