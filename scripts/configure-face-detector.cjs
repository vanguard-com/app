// Version-pinned native throttle: the upstream output has preview resolution and backpressure,
// but no inference-rate option. Gate BEFORE ML Kit, not just JS callbacks, to limit battery use.
const fs = require('node:fs');
const path = require('node:path');
const root = path.dirname(require.resolve('react-native-vision-camera-face-detector/package.json'));
const marker = 'LUMI_FRAMING_12_FPS';
const patches = [
  [
    'ios/HybridFaceDetectorOutput.swift',
    '  private var isBusy = false',
    '  private var lastDetectionTime: TimeInterval = 0 // ' +
      marker +
      '\n  private var isBusy = false',
    '    if isBusy { return }',
    '    if isBusy { return }\n    let now = ProcessInfo.processInfo.systemUptime\n    if now - lastDetectionTime < (1.0 / 12.0) { return }\n    lastDetectionTime = now',
  ],
  [
    'android/src/main/java/com/margelo/nitro/camera/facedetector/HybridFaceDetectorOutput.kt',
    '  private var isBusy = AtomicBoolean(false)',
    '  private var lastDetectionNanos = 0L // ' +
      marker +
      '\n  private var isBusy = AtomicBoolean(false)',
    '  override fun analyze(imageProxy: ImageProxy) {',
    '  override fun analyze(imageProxy: ImageProxy) {\n    val now = System.nanoTime()\n    if (now - lastDetectionNanos < 83_333_333L) {\n      imageProxy.close()\n      return\n    }\n    lastDetectionNanos = now',
  ],
];
for (const [relative, field, replacementField, gate, replacementGate] of patches) {
  const file = path.join(root, relative);
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes(marker)) continue;
  if (!source.includes(field) || !source.includes(gate))
    throw new Error('Face detector source changed; review Lumi throttle: ' + relative);
  fs.writeFileSync(file, source.replace(field, replacementField).replace(gate, replacementGate));
}

// fast-tflite runs every model on 1 thread. Only the D-FINE object models get more.
const tflite = path.join(
  path.dirname(require.resolve('react-native-fast-tflite/package.json')),
  'cpp/HybridTfliteModule.cpp',
);
const native = fs.readFileSync(tflite, 'utf8');
if (!native.includes('LUMI_LARGE_MODEL_THREADS')) {
  const anchor = '  TfLiteInterpreterOptions* options = TfLiteInterpreterOptionsCreate();\n';
  if (!native.includes(anchor))
    throw new Error('TFLite source changed; review Lumi large model threads');
  fs.writeFileSync(
    tflite,
    native.replace(
      anchor,
      anchor +
        `  // LUMI_LARGE_MODEL_THREADS: iPhones have 2 fast cores, recent Android phones about 4.
  if (modelData->size() > 16 * 1024 * 1024) {
#ifdef __APPLE__
    TfLiteInterpreterOptionsSetNumThreads(options, 2);
#else
    TfLiteInterpreterOptionsSetNumThreads(options, threads());
#endif
  }
`,
    ),
  );
}

// TensorFlow Lite's C API leaves its fast CPU engine, XNNPACK, off. The object models take about 1.6 s a check
// without it and 0.1 to 0.3 s with it, on the same 4 ARM cores. Android's package contains it but not its header.
const withThreads = fs.readFileSync(tflite, 'utf8');
if (!withThreads.includes('LUMI_XNNPACK')) {
  const edits = [
    [
      'namespace margelo::nitro::tflite {\n',
      `#if defined(ANDROID)
#include <algorithm>
#include <dlfcn.h>
#include <thread>
#endif
namespace {
// LUMI_XNNPACK
#if defined(ANDROID)
// More threads than free cores wait for each other: on 2 cores, 4 threads took 1.7 times as long as 2.
int32_t threads() {
  return std::clamp<int32_t>(static_cast<int32_t>(std::thread::hardware_concurrency() / 2), 1, 4);
}
// The options start with num_threads. The spare room keeps any version of the struct inside it.
struct XnnpackOptions {
  int32_t num_threads;
  char rest[508];
};
#else
int32_t threads() { return 2; }
using XnnpackOptions = TfLiteXNNPackDelegateOptions;
#endif
struct Xnnpack {
  XnnpackOptions (*defaults)() = nullptr;
  TfLiteDelegate* (*create)(const XnnpackOptions*) = nullptr;
  void (*destroy)(TfLiteDelegate*) = nullptr;
};
const Xnnpack& xnnpack() {
  static const Xnnpack found = [] {
    Xnnpack x;
#if defined(ANDROID)
    void* library = dlopen("libtensorflowlite_jni.so", RTLD_NOW);
    if (library == nullptr) return x;
    x.defaults = reinterpret_cast<XnnpackOptions (*)()>(dlsym(library, "TfLiteXNNPackDelegateOptionsDefault"));
    x.create = reinterpret_cast<TfLiteDelegate* (*)(const XnnpackOptions*)>(dlsym(library, "TfLiteXNNPackDelegateCreate"));
    x.destroy = reinterpret_cast<void (*)(TfLiteDelegate*)>(dlsym(library, "TfLiteXNNPackDelegateDelete"));
#else
    x.defaults = TfLiteXNNPackDelegateOptionsDefault;
    x.create = TfLiteXNNPackDelegateCreate;
    x.destroy = TfLiteXNNPackDelegateDelete;
#endif
    return x;
  }();
  return found;
}
} // namespace

namespace margelo::nitro::tflite {
`,
    ],
    [
      '  TfLiteInterpreter* interpreter = TfLiteInterpreterCreate(model, options);\n',
      `  if (modelData->size() > 16 * 1024 * 1024 && delegates.empty()) {
    const Xnnpack& fast = xnnpack();
    if (fast.defaults != nullptr && fast.create != nullptr && fast.destroy != nullptr) {
      XnnpackOptions choices = fast.defaults();
      choices.num_threads = threads();
      TfLiteDelegate* engine = fast.create(&choices);
      TfLiteInterpreterOptions* fastOptions = TfLiteInterpreterOptionsCreate();
      TfLiteInterpreterOptionsSetNumThreads(fastOptions, threads());
      if (engine != nullptr) TfLiteInterpreterOptionsAddDelegate(fastOptions, engine);
      TfLiteInterpreter* quick = engine == nullptr ? nullptr : TfLiteInterpreterCreate(model, fastOptions);
      TfLiteInterpreterOptionsDelete(fastOptions);
      if (quick != nullptr) {
        TfLiteInterpreterOptionsDelete(options);
        TfLiteModelDelete(model);
        // The engine has to outlive the interpreter that uses it.
        return std::shared_ptr<HybridTfliteModel>(
            new HybridTfliteModel(quick, modelData, delegates), [engine](HybridTfliteModel* done) {
              delete done;
              xnnpack().destroy(engine);
            });
      }
      if (engine != nullptr) fast.destroy(engine);
    }
  }

  TfLiteInterpreter* interpreter = TfLiteInterpreterCreate(model, options);
`,
    ],
  ];
  let next = withThreads;
  for (const [from, to] of edits) {
    if (!next.includes(from)) throw new Error('TFLite source changed; review Lumi XNNPACK');
    next = next.replace(from, () => to);
  }
  fs.writeFileSync(tflite, next);
}

// In a release build Android names a bundled model like "assets_models_facelooks", which is a resource and not a URL,
// so upstream's URL(path) throws and no model ever loads. Map the resource instead, without copying it into memory.
const loader = path.join(
  path.dirname(require.resolve('react-native-fast-tflite/package.json')),
  'android/src/main/java/com/margelo/nitro/tflite/HybridAssetLoader.kt',
);
const kotlin = fs.readFileSync(loader, 'utf8');
if (!kotlin.includes('LUMI_MODEL_PACK')) {
  const read =
    '      val bytes = URL(path).readBytes()\n      return@async ArrayBuffer.copy(bytes)\n';
  const imports = 'import com.margelo.nitro.core.ArrayBuffer\n';
  if (!kotlin.includes(read) || !kotlin.includes(imports))
    throw new Error('TFLite asset loader changed; review Lumi release resources');
  fs.writeFileSync(
    loader,
    kotlin
      .replace(
        imports,
        'import com.margelo.nitro.NitroModules\n' +
          imports +
          'import java.io.FileInputStream\nimport java.nio.channels.FileChannel\n',
      )
      .replace(
        read,
        `      // LUMI_RELEASE_RESOURCES
      if (path.contains(":")) return@async ArrayBuffer.copy(URL(path).readBytes())
      val context =
        NitroModules.applicationContext ?: throw Error("TFLite: The app has no context yet!")
      val id = context.resources.getIdentifier(path, "raw", context.packageName)
      // LUMI_MODEL_PACK: in the Google Play bundle the large models are assets, not resources.
      val opened =
        if (id != 0) context.resources.openRawResourceFd(id)
        else
          try {
            context.assets.openFd("models/$path.tflite")
          } catch (missing: java.io.IOException) {
            throw Error("TFLite: No bundled model is named $path!", missing)
          }
      return@async opened.use { file ->
        FileInputStream(file.fileDescriptor).channel.use { channel ->
          ArrayBuffer.wrap(
            channel.map(FileChannel.MapMode.READ_ONLY, file.startOffset, file.declaredLength),
          )
        }
      }
`,
      ),
  );
}

// On iPhone, VisionCamera turns a frame point upright before the preview layer converts it. The frame's pixels, ML Kit's
// face boxes and the layer's "capture device point" all use the unturned sensor picture, so sides became up and down:
// a face cut off at the side was told to raise the phone. Google's ML Kit sample passes the points on unturned too.
const converter = path.join(
  path.dirname(require.resolve('react-native-vision-camera/package.json')),
  'ios/Utils/FrameCoordinateSystemConverter.swift',
);
const swift = fs.readFileSync(converter, 'utf8');
if (!swift.includes('LUMI_SENSOR_POINTS')) {
  const start = '    var matrix = CGAffineTransform.identity\n';
  if (swift.split(start).length !== 2)
    throw new Error('VisionCamera point conversion changed; review Lumi sensor points');
  fs.writeFileSync(
    converter,
    swift.replace(
      start,
      `    // LUMI_SENSOR_POINTS: Lumi never asks for physically turned buffers, so they already match the sensor.
    let orientation = CameraOrientation.up
    let isMirrored = false
${start}`,
    ),
  );
}
