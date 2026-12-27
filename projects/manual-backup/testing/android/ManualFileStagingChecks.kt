package io.github.actionanand.ngar.manualbackup

import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.util.concurrent.CancellationException

internal fun checkManualFileStaging() {
    val directory = Files.createTempDirectory("manual-staging-test").toFile()
    try {
        val file = File(directory, "source")
        val staging = ManualFileStaging(file, MANUAL_CHUNK_BYTES.toLong() + 1)
        val block = ByteArray(MANUAL_CHUNK_BYTES) { 10 }
        check(!staging.accepts(1, block.size) && !staging.accepts(0, block.size + 1))
        check(runCatching(staging::verifiedSource).isFailure)
        staging.append(0, block) {}
        check(!staging.accepts(0, block.size) && !staging.accepts(staging.offset, 2))
        check(runCatching(staging::verifiedSource).isFailure)
        staging.append(block.size.toLong(), byteArrayOf(42)) {}
        check(staging.verifiedSource() == file && file.readBytes().last() == 42.toByte())

        val cancellation = CancellationException("cancelled while reading")
        var closed = false
        var reads = 0
        val slow = object : ByteArrayInputStream(block) {
            override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
                reads++
                return super.read(buffer, offset, length)
            }

            override fun close() { closed = true }
        }
        val selected = File(directory, "selected")
        val interrupted = runCatching {
            copyManualSelection(slow, selected, block.size.toLong(), { if (reads > 0) throw cancellation }) { error("size") }
        }
        check(interrupted.exceptionOrNull() === cancellation && closed && selected.length() == 0L)
        check(runCatching {
            copyManualSelection(block.inputStream(), selected, 64, {}) { throw IOException("size") }
        }.exceptionOrNull()?.message == "size")
        check(copyManualSelection(block.inputStream(), selected, block.size.toLong(), {}) { error("size") } == block.size.toLong())
        check(file.inputStream().use { it.skip(block.size.toLong()); it.read() } == 42)
        check(selected.readBytes().contentEquals(block))
    } finally { check(directory.deleteRecursively()) }
    println("Manual file staging checks passed")
}
