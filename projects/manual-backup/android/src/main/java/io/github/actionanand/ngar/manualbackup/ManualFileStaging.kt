package io.github.actionanand.ngar.manualbackup

import java.io.File
import java.io.InputStream
import java.io.IOException

internal const val MANUAL_CHUNK_BYTES = 192 * 1024

/** The bridge serializes ownership. Only an exact, complete source reaches Maven. */
internal class ManualFileStaging(val file: File, val size: Long, initialOffset: Long = 0) {
    var offset = initialOffset
        private set

    fun accepts(at: Long, count: Int): Boolean =
        at == offset && count in 1..MANUAL_CHUNK_BYTES && count.toLong() <= size - offset

    fun append(at: Long, bytes: ByteArray, check: () -> Unit) {
        require(accepts(at, bytes.size))
        check()
        file.appendBytes(bytes)
        check()
        offset += bytes.size
    }

    fun verifiedSource(): File {
        require(offset == size && file.length() == size) { "Incomplete native staging" }
        return file
    }
}

internal fun copyManualSelection(input: InputStream, destination: File, limit: Long, check: () -> Unit,
    tooLarge: () -> Nothing): Long = input.use { source ->
    destination.outputStream().use { output ->
        var total = 0L
        val buffer = ByteArray(64 * 1024)
        try {
            while (true) {
                check()
                val count = source.read(buffer)
                check()
                if (count == -1) break
                if (count <= 0) throw IOException("Document provider did not advance")
                if (count > limit - total) tooLarge()
                output.write(buffer, 0, count)
                total += count
            }
            total
        } finally { buffer.fill(0) }
    }
}
