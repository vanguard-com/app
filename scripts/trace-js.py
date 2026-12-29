"""Temporary: shows why a model gives no result in the emulator. Usage: trace-js.py background|models"""
import re, sys


def edit(path, *pairs):
    text = open(path).read()
    for old, new in pairs:
        assert old in text, (path, old)
        text = text.replace(old, new, 1)
    open(path, "w").write(text)


if sys.argv[1] == "background":
    p = "src/features/background/useBackgroundCamera.ts"
    edit(p,
         ("                  // The main list still stands without furniture.\n                }", "                }"),
         ("                } catch {\n                }\n              };", "                } catch (e) {\n                  console.log('TRACE rooms', String(e));\n                }\n              };"),
         ("                } catch {\n                  // Some phones", "                } catch (e) {\n                  console.log('TRACE resizer', String(e));\n                  // Some phones"),
         ("              if (!outputs) {", "              console.log('TRACE run', kind, size, !!resizer, !!outputs, frame.width, frame.height, frame.pixelFormat);\n              if (!outputs) {"),
         ("              took = Date.now() - now;", "              took = Date.now() - now;\n              console.log('TRACE took', took);"),
         ("            } catch {\n              scheduleOnRN(failed", "            } catch (e) {\n              console.log('TRACE check failed', String(e));\n              scheduleOnRN(failed"),
         ("      } catch {\n        if (checking && model)", "      } catch (e) {\n        console.log('TRACE frame failed', String(e));\n        if (checking && model)"),
         ("        .catch(() => {\n          if (abandoned)", "        .catch((e) => {\n          console.log('TRACE load failed', String(e));\n          if (abandoned)"),
         ("    ) => {\n      if (!latest.current.active", "    ) => {\n      if (detections) console.log('TRACE result', generation, expected.current, latest.current.active, took, used, detections.length);\n      if (!latest.current.active"))
    edit("src/features/background/resources.ts",
         ("  } catch (error) {\n", "  } catch (error) {\n    console.log('TRACE model failed', kind, String(error));\n"),
         ("  const size = OBJECT_INPUT_SIZE[kind];\n  // Phones", "  console.log('TRACE loaded', kind, !!rooms);\n  const size = OBJECT_INPUT_SIZE[kind];\n  // Phones"))
else:
    names = ["face_landmarks_detector", "face_blendshapes", "face-looks", "face-emotions", "movenet-lightning",
             "efficientdet-lite2", "dfine-s", "dfine-rooms", "dfine-l"]
    list_ = ",\n".join(f"  ['{n}', require('../assets/models/{n}.tflite')]" for n in names)
    edit("app/_layout.tsx",
         ("applyAudioSession();", """applyAudioSession();
const all: [string, any][] = [
%s,
];
setTimeout(async () => {
  for (const [name, asset] of all) {
    try {
      const t0 = Date.now();
      const m = await require('react-native-fast-tflite').loadTensorflowModel(asset, []);
      const t1 = Date.now();
      const bytes: any = { float32: 4, uint8: 1, int32: 4, int8: 1 };
      const input = m.inputs.map((i: any) => {
        const n = i.shape.reduce((a: number, b: number) => a * b, 1);
        const b = new ArrayBuffer(n * bytes[i.dataType]);
        if (i.dataType === 'float32') new Float32Array(b).fill(0.5);
        else new Uint8Array(b).fill(127);
        return b;
      });
      console.log('TRACE model', name, 'load', t1 - t0, JSON.stringify(m.inputs), JSON.stringify(m.outputs).slice(0, 120));
      const out = m.runSync(input);
      const first = new Float32Array(out[0]).slice(0, 6);
      console.log('TRACE ran', name, Date.now() - t1, 'ms', Array.from(first).join(' '));
      m.dispose();
    } catch (e) {
      console.log('TRACE model failed', name, String(e));
    }
  }
  console.log('TRACE models done');
}, 5000);""" % list_))
