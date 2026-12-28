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
    TfLiteInterpreterOptionsSetNumThreads(options, 4);
#endif
  }
`,
    ),
  );
}

// In a release build Android names a bundled model like "assets_models_facelooks", which is a resource and not a URL,
// so upstream's URL(path) throws and no model ever loads. Map the resource instead, without copying it into memory.
const loader = path.join(
  path.dirname(require.resolve('react-native-fast-tflite/package.json')),
  'android/src/main/java/com/margelo/nitro/tflite/HybridAssetLoader.kt',
);
const kotlin = fs.readFileSync(loader, 'utf8');
if (!kotlin.includes('LUMI_RELEASE_RESOURCES')) {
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
      if (id == 0) throw Error("TFLite: No bundled model is named $path!")
      return@async context.resources.openRawResourceFd(id).use { file ->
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
