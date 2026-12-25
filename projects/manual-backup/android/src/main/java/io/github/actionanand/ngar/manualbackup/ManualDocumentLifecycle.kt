package io.github.actionanand.ngar.manualbackup

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream

internal class ManualDocumentLifecycle {
    enum class Stage { WAITING, READING, SELECTED, WRITING, COMMITTED, FAILED, CANCELLED }

    @Volatile var stage = Stage.WAITING
        private set
    @Volatile private var attached = true

    val canDeliver: Boolean get() = attached && stage != Stage.CANCELLED

    @Synchronized fun receive(stageAfterChooser: Stage): Boolean {
        if (!attached || stage != Stage.WAITING) return false
        stage = stageAfterChooser
        return true
    }

    @Synchronized fun cancel(): Boolean {
        if (stage != Stage.WAITING && stage != Stage.READING && stage != Stage.SELECTED) return false
        stage = Stage.CANCELLED
        return true
    }

    @Synchronized fun detach(): Boolean {
        attached = false
        return cancel()
    }

    fun read(input: InputStream, limit: Long, check: () -> Unit, tooLarge: () -> Nothing): ByteArray = input.use {
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(32 * 1024)
        try {
            while (true) {
                check()
                val count = input.read(buffer)
                check()
                if (count < 0) break
                if (output.size().toLong() + count > limit) tooLarge()
                output.write(buffer, 0, count)
            }
            output.toByteArray()
        } finally { buffer.fill(0) }
    }

    @Synchronized private fun dispatchWrite(authorize: () -> Unit): Boolean {
        if (!attached || stage != Stage.SELECTED) return false
        authorize()
        stage = Stage.WRITING
        return true
    }

    fun write(input: InputStream, authorize: () -> Unit, onDispatch: () -> Unit,
        open: () -> OutputStream): Boolean {
        if (!dispatchWrite(authorize)) return false
        try {
            onDispatch()
            open().use { output -> input.copyTo(output) }
            stage = Stage.COMMITTED
            return true
        } catch (error: Exception) {
            stage = Stage.FAILED
            throw error
        }
    }
}
