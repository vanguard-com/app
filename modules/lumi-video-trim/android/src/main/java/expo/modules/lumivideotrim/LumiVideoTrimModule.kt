package expo.modules.lumivideotrim

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.ByteBuffer
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID

/** Copies encoded samples without decoding them, so picture and sound keep their quality. */
class LumiVideoTrimModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LumiVideoTrim")
    AsyncFunction("keepStart") { uri: String, keepMs: Double -> keepStart(uri, keepMs) }
  }

  private fun keepStart(uri: String, keepMs: Double) {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == "file" && keepMs > 0)
    val source = File(requireNotNull(parsed.path))
    val cache = requireNotNull(appContext.reactContext).cacheDir
    val output = File(cache, "lumi-trim-${UUID.randomUUID()}.mp4")
    try {
      val tracks = copy(source, output, (keepMs * 1000).toLong())
      verify(output, tracks)
      Files.move(output.toPath(), source.toPath(), StandardCopyOption.REPLACE_EXISTING)
    } finally {
      output.delete()
    }
  }

  private fun copy(source: File, output: File, limitUs: Long): Int {
    val extractor = MediaExtractor()
    var muxer: MediaMuxer? = null
    try {
      extractor.setDataSource(source.path)
      val writer = MediaMuxer(output.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      muxer = writer
      val tracks = mutableMapOf<Int, Int>()
      for (index in 0 until extractor.trackCount) {
        val format = extractor.getTrackFormat(index)
        val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
        if (!mime.startsWith("video/") && !mime.startsWith("audio/")) continue
        if (mime.startsWith("video/") && format.containsKey(MediaFormat.KEY_ROTATION))
          writer.setOrientationHint(format.getInteger(MediaFormat.KEY_ROTATION))
        extractor.selectTrack(index)
        tracks[index] = writer.addTrack(format)
      }
      check(tracks.isNotEmpty()) { "No media tracks" }
      writer.start()
      var buffer = ByteBuffer.allocate(1024 * 1024)
      val info = MediaCodec.BufferInfo()
      while (extractor.sampleTrackIndex >= 0) {
        val time = extractor.sampleTime
        // Tracks are interleaved closely, so nothing wanted follows this margin.
        if (time > limitUs + 1_000_000) break
        if (time < limitUs) {
          val size = extractor.sampleSize.toInt()
          if (size > buffer.capacity()) buffer = ByteBuffer.allocate(size)
          buffer.clear()
          val count = extractor.readSampleData(buffer, 0)
          if (count < 0) break
          val key = extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0
          info.set(0, count, time, if (key) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
          writer.writeSampleData(tracks.getValue(extractor.sampleTrackIndex), buffer, info)
        }
        extractor.advance()
      }
      // stop() writes the index. If it throws, the caller keeps the original file.
      writer.stop()
      return tracks.size
    } finally {
      muxer?.release()
      extractor.release()
    }
  }

  /** Never replace someone's take with a file that does not open. */
  private fun verify(output: File, tracks: Int) {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(output.path)
      check(extractor.trackCount == tracks) { "Trimmed file lost a track" }
      for (index in 0 until tracks)
        check(extractor.getTrackFormat(index).getLong(MediaFormat.KEY_DURATION) > 0) { "Empty track" }
    } finally {
      extractor.release()
    }
  }
}
