package io.ngar.dropboxfixture

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Debug
import android.os.StatFs
import android.os.SystemClock
import android.util.Log
import com.actionanand.ar.dropboxsync.ManualBackupFileResult
import com.actionanand.ar.dropboxsync.ManualBackupPasswordConfig
import com.actionanand.ar.dropboxsync.ManualBackupPasswordManager
import com.actionanand.ar.dropboxsync.ManualBackupRestoreResult
import com.actionanand.ar.dropboxsync.ManualBackupResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import java.util.UUID

/** Test-only synthetic archive with financial metadata and generated JPEGs. */
internal suspend fun manualFileBenchmark(context: Context, legacy: Boolean, legacyMiB: Int): JSArray {
    val mib = 1024L * 1024
    val root = File(context.cacheDir, "manual-benchmark-${UUID.randomUUID()}")
    check(StatFs(context.cacheDir.path).availableBytes > 1024L * mib && root.mkdir())
    val observations = mutableListOf<JSObject>()
    val password = "Synthetic benchmark receipt basket".toCharArray()
    val namespace = "benchmark-manual-fixture"
    try {
        val passwordManager = ManualBackupPasswordManager(context, ManualBackupPasswordConfig(namespace, 256L * mib, 256L * mib))
        val passwordResult = passwordManager.resetPassword(password, password, confirmed = true)
        check(passwordResult is ManualBackupResult.Success)
        for (size in if (legacy) listOf(legacyMiB.toLong()) else listOf(64L, 129L, 192L)) {
            Log.i("BackupManualBenchmark", "dataset target_mib=$size legacy=$legacy")
            val input = File(root, "snapshot")
            try {
                val payloadLength = generate(input, size * mib)
                val original = digest(input)
                for (compress in if (legacy) emptyList() else listOf(true, false)) {
                    val manager = ManualBackupPasswordManager(context,
                        ManualBackupPasswordConfig(namespace, 256L * mib, 256L * mib, compressionEnabled = compress))
                    val started = SystemClock.elapsedRealtime()
                    val result = manager.encodeFile(input) as? ManualBackupFileResult.Success ?: error("File encoding failed")
                    val preparedAt = SystemClock.elapsedRealtime()
                    result.prepared.use { handle ->
                        val stored = File(root, "stored")
                        try {
                            handle.useFile { backup -> backup.copyTo(stored) }
                            val restoreStarted = SystemClock.elapsedRealtime()
                            val decoded = manager.decodeFileForRestore(stored) as? ManualBackupFileResult.Success ?: error("File decoding failed")
                            val decodedAt = SystemClock.elapsedRealtime()
                            decoded.prepared.use { clear ->
                                val restored = clear.useFile(::digest)
                                check(restored == original)
                                val sample = JSObject().put("mode", "file").put("compressed", compress)
                                    .put("originalBytes", payloadLength).put("storedBytes", handle.sizeBytes)
                                    .put("storedRatio", handle.sizeBytes.toDouble() / payloadLength)
                                    .put("bridgeStagingBytes", input.length() + stored.length())
                                    .put("verifiedOutputBytes", handle.sizeBytes + clear.sizeBytes)
                                    .put("javaHeapSampleBytes", Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory())
                                    .put("processPssSampleKiB", Debug.getPss())
                                    .put("encodeMillis", preparedAt - started).put("decodeMillis", decodedAt - restoreStarted)
                                    .put("originalSha256", original).put("restoredSha256", restored)
                                observations += sample
                                Log.i("BackupManualBenchmark", sample.toString())
                            }
                        } finally { stored.delete() }
                    }
                }
                if (legacy) {
                    check(payloadLength <= 64 * mib)
                    val byteManager = ManualBackupPasswordManager(context, ManualBackupPasswordConfig(namespace, 64 * mib, 64 * mib))
                    val started = SystemClock.elapsedRealtime()
                    val originalBytes = input.readBytes()
                    try {
                        val encoded = (byteManager.encode(originalBytes) as ManualBackupResult.Success).value
                        try {
                            val preparedAt = SystemClock.elapsedRealtime()
                            val decoded = (byteManager.decodeForRestore(encoded) as ManualBackupRestoreResult.Success).value
                            try {
                                val decodedAt = SystemClock.elapsedRealtime()
                                val restored = hex(MessageDigest.getInstance("SHA-256").digest(decoded))
                                check(restored == original)
                                val sample = JSObject().put("mode", "legacy").put("compressed", true)
                                    .put("originalBytes", payloadLength).put("storedBytes", encoded.size)
                                    .put("storedRatio", encoded.size.toDouble() / payloadLength)
                                    .put("javaHeapSampleBytes", Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory())
                                    .put("processPssSampleKiB", Debug.getPss())
                                    .put("encodeMillis", preparedAt - started).put("decodeMillis", decodedAt - preparedAt)
                                    .put("originalSha256", original).put("restoredSha256", restored)
                                observations += sample
                                Log.i("BackupManualBenchmark", sample.toString())
                            } finally { decoded.fill(0) }
                        } finally { encoded.fill(0) }
                    } finally { originalBytes.fill(0) }
                }
            } finally { input.delete() }
        }
        return JSArray(observations)
    } finally { password.fill('\u0000'); root.deleteRecursively() }
}

private fun generate(file: File, target: Long): Long {
    val jpeg = List(20) { index ->
        val image = Bitmap.createBitmap(420, 580, Bitmap.Config.ARGB_8888)
        try {
            val canvas = Canvas(image)
            canvas.drawColor(0xfffaf8f0.toInt())
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xff282724.toInt(); textSize = 16f }
            repeat(25) { line -> canvas.drawText("Synthetic receipt $index | Line $line       ${(index + line) * 19}", 24f, 36f + line * 18, paint) }
            ByteArrayOutputStream().use { output ->
                check(image.compress(Bitmap.CompressFormat.JPEG, 86, output))
                output.toByteArray()
            }
        } finally { image.recycle() }
    }
    file.outputStream().buffered().use { output ->
        repeat(10_000) { id ->
            output.write("{\"transaction\":$id,\"account\":${id % 8},\"wallet\":${id % 5},\"category\":\"custom-${id % 17}\",\"amountMinor\":${id % 1000},\"receipt\":\"receipt-${id % 20}.jpg\"}\n".toByteArray())
        }
    }
    var total = file.length()
    file.appendOutputStream().buffered().use { output ->
        var index = 0
        while (true) {
            val image = jpeg[index++ % jpeg.size]
            if (total + image.size + Int.SIZE_BYTES > target) break
            output.write(java.nio.ByteBuffer.allocate(Int.SIZE_BYTES).putInt(image.size).array())
            output.write(image)
            total += image.size + Int.SIZE_BYTES
        }
    }
    return total
}

private fun File.appendOutputStream() = java.io.FileOutputStream(this, true)

private fun digest(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            digest.update(buffer, 0, count)
        }
    }
    return hex(digest.digest())
}

private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }
