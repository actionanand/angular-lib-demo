package io.github.actionanand.ngar.manualbackup

import java.io.File
import java.nio.file.Files
import java.util.concurrent.TimeUnit

internal fun workspaceChild(args: Array<String>) {
    check(args.first() == "--workspace-child")
    val cache = File(args[1])
    val owner = ManualBackupWorkspace.open(cache)
    File(owner.directory, "stage-test.data").writeText("synthetic partial data")
    // Opening a second workspace scans the first from the same JVM. Merely opening
    // and closing a second channel to its marker can silently drop the POSIX lock.
    val peer = ManualBackupWorkspace.open(File(cache, "."))
    File(peer.directory, "selection-test.data").writeText("synthetic selection")
    println("${owner.directory.name} ${peer.directory.name}")
    System.out.flush()
    System.`in`.read()
    peer.close()
    owner.close()
}

internal fun checkWorkspaceRecovery() {
    val cache = Files.createTempDirectory("manual-workspace-test").toFile()
    val java = File(System.getProperty("java.home"), "bin/java").path
    val child = ProcessBuilder(java, "-cp", System.getProperty("java.class.path"),
        "io.github.actionanand.ngar.manualbackup.ManualDocumentLifecycleChecksKt", "--workspace-child", cache.path)
        .redirectErrorStream(true).start()
    try {
        val output = child.inputStream.bufferedReader()
        val limit = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        while (!output.ready() && child.isAlive && System.nanoTime() < limit) Thread.sleep(10)
        check(output.ready())
        val root = File(cache, ManualBackupWorkspace.DIRECTORY)
        val directories = output.readLine().split(' ')
        check(directories.size == 2 && directories.all { it.startsWith("session-") })
        val (first, second) = directories.map { File(root, it) }
        val staged = File(first, "stage-test.data")
        val selected = File(second, "selection-test.data")
        val unrelated = File(cache, "user-data").apply { writeText("preserve") }
        val legacy = File(cache, "ngar-manual-backups").apply { mkdir() }
        val oldStage = File(legacy, "selection-123456.data").apply { writeText("previous fixture") }
        val previouslyShared = File(legacy, "old-share").apply { mkdir() }
        val sharedFile = File(previouslyShared, "receipt.ards").apply { writeText("recipient may still need it") }
        val live = ManualBackupWorkspace.open(cache)
        val liveFile = File(live.directory, "selection-test.data").apply { writeText("live") }
        check(staged.isFile && staged.readText() == "synthetic partial data") {
            "Cross-process scanning reclaimed a live workspace after its JVM scanned another workspace"
        }
        check(selected.isFile && selected.readText() == "synthetic selection")
        check(liveFile.isFile && !oldStage.exists() && sharedFile.isFile)
        child.destroyForcibly()
        check(child.waitFor(10, TimeUnit.SECONDS))
        val recovered = ManualBackupWorkspace.open(cache)
        check(!first.exists() && !second.exists() && liveFile.isFile && unrelated.isFile && sharedFile.isFile)
        recovered.close()
        live.close()
        check(!live.directory.exists() && !recovered.directory.exists())
        println("Manual backup workspace process-death, concurrent ownership and orphan recovery passed")
    } finally {
        if (child.isAlive) {
            child.destroyForcibly()
            child.waitFor(10, TimeUnit.SECONDS)
        }
        check(cache.deleteRecursively())
    }
}
