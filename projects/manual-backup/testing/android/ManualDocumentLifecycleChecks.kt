package io.github.actionanand.ngar.manualbackup

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread

private typealias Stage = ManualDocumentLifecycle.Stage

private fun CountDownLatch.awaitStep() = check(await(5, TimeUnit.SECONDS)) { "Document barrier was not reached" }

fun main(args: Array<String>) {
    if (args.isNotEmpty()) {
        workspaceChild(args)
        return
    }
    cancellationDuringRead()
    providerReadFailures()
    authorizationLostDuringRead()
    cancellationBeforeOpen()
    destructionDuringCommittedWrite()
    providerWriteFailure()
    println("6 manual document lifecycle checks passed")
    checkManualFileStaging()
    checkWorkspaceRecovery()
}

private fun cancellationDuringRead() {
    val document = ManualDocumentLifecycle()
    check(document.receive(Stage.READING))
    check(!document.receive(Stage.READING))
    val entered = CountDownLatch(1)
    val resume = CountDownLatch(1)
    val closed = CountDownLatch(1)
    val result = AtomicReference<Result<ByteArray>>()
    val input = object : InputStream() {
        override fun read(): Int = error("Expected a bounded chunk read")
        override fun read(buffer: ByteArray): Int {
            entered.countDown()
            resume.awaitStep()
            buffer[0] = 42
            return 1
        }
        override fun close() = closed.countDown()
    }
    val reader = thread(isDaemon = true) {
        result.set(runCatching { document.read(input, 20, { check(document.canDeliver) }) { error("Too large") } })
    }
    entered.awaitStep()
    try {
        check(document.cancel())
        check(!document.canDeliver && closed.count == 1L)
    } finally { resume.countDown() }
    reader.join(5000)
    check(result.get().isFailure && closed.count == 0L)
    check(!document.receive(Stage.READING))
    val retry = ManualDocumentLifecycle()
    check(retry.receive(Stage.READING))
    check(retry.read(byteArrayOf(42).inputStream(), 20, {}) { error("Too large") }.contentEquals(byteArrayOf(42)))
}

private fun providerReadFailures() {
    for (failure in listOf(IOException(), SecurityException(), FileNotFoundException())) {
        val document = ManualDocumentLifecycle()
        check(document.receive(Stage.READING))
        var closed = false
        val input = object : InputStream() {
            override fun read(): Int = throw failure
            override fun close() { closed = true }
        }
        check(runCatching { document.read(input, 20, {}) { error("Too large") } }.exceptionOrNull() === failure)
        check(closed)
    }
}

private fun authorizationLostDuringRead() {
    val document = ManualDocumentLifecycle()
    check(document.receive(Stage.READING))
    var allowed = true
    val input = object : ByteArrayInputStream(byteArrayOf(42)) {
        override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
            allowed = false
            return super.read(buffer, offset, length)
        }
    }
    val result = runCatching { document.read(input, 20, { check(allowed) }) { error("Too large") } }
    check(result.isFailure)
}

private fun cancellationBeforeOpen() {
    val waiting = ManualDocumentLifecycle()
    check(waiting.cancel())
    check(!waiting.receive(Stage.SELECTED))
    val selected = ManualDocumentLifecycle()
    check(selected.receive(Stage.SELECTED))
    check(selected.cancel())
    check(!selected.write(byteArrayOf(42).inputStream(), { error("Cancelled") }, { error("Dispatched") }) { error("Opened") })
}

private fun destructionDuringCommittedWrite() {
    val document = ManualDocumentLifecycle()
    check(document.receive(Stage.SELECTED))
    val opened = CountDownLatch(1)
    val resume = CountDownLatch(1)
    val output = object : ByteArrayOutputStream() {
        var closed = false
        override fun close() { closed = true }
    }
    val result = AtomicReference<Result<Boolean>>()
    val worker = thread(isDaemon = true) {
        result.set(runCatching {
            document.write(byteArrayOf(42).inputStream(), {}, {}) {
                opened.countDown()
                resume.awaitStep()
                output
            }
        })
    }
    opened.awaitStep()
    try {
        check(document.stage == Stage.WRITING && !document.cancel())
        check(!document.detach() && !document.canDeliver)
    } finally { resume.countDown() }
    worker.join(5000)
    check(result.get().getOrThrow() && output.closed)
    check(document.stage == Stage.COMMITTED && output.toByteArray().contentEquals(byteArrayOf(42)))
    check(!document.cancel() && !document.canDeliver)
    check(!document.write(byteArrayOf(42).inputStream(), {}, {}) { error("Replayed") })
}

private fun providerWriteFailure() {
    val document = ManualDocumentLifecycle()
    check(document.receive(Stage.SELECTED))
    val failure = IOException("Provider close failed")
    val output = object : OutputStream() {
        override fun write(value: Int) {}
        override fun close() { throw failure }
    }
    val result = runCatching { document.write(byteArrayOf(42).inputStream(), {}, {}) { output } }
    check(result.exceptionOrNull() === failure && document.stage == Stage.FAILED)
    val retry = ManualDocumentLifecycle()
    check(retry.receive(Stage.SELECTED))
    check(retry.write(byteArrayOf(42).inputStream(), {}, {}) { ByteArrayOutputStream() })
}
