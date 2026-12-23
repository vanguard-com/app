import AVFoundation
import ExpoModulesCore

/// Copies encoded samples without decoding them, so picture and sound keep their quality.
public class LumiVideoTrimModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LumiVideoTrim")
    AsyncFunction("keepStart") { (uri: String, keepMs: Double, promise: Promise) in
      guard let source = URL(string: uri), source.isFileURL, keepMs > 0,
        let session = AVAssetExportSession(
          asset: AVURLAsset(url: source), presetName: AVAssetExportPresetPassthrough)
      else {
        promise.reject("ERR_TRIM", "The recording could not be opened")
        return
      }
      let type: AVFileType = source.pathExtension.lowercased() == "mov" ? .mov : .mp4
      let output = FileManager.default.temporaryDirectory
        .appendingPathComponent("lumi-trim-" + UUID().uuidString)
        .appendingPathExtension(source.pathExtension)
      session.outputURL = output
      session.outputFileType = type
      session.timeRange = CMTimeRange(
        start: .zero, duration: CMTime(value: Int64(keepMs), timescale: 1000))
      session.exportAsynchronously {
        defer { try? FileManager.default.removeItem(at: output) }
        guard session.status == .completed else {
          promise.reject("ERR_TRIM", session.error?.localizedDescription ?? "Trim failed")
          return
        }
        do {
          _ = try FileManager.default.replaceItemAt(source, withItemAt: output)
          promise.resolve(nil)
        } catch {
          promise.reject("ERR_TRIM", error.localizedDescription)
        }
      }
    }
  }
}
