package io.github.actionanand.ngar.manualbackup

import java.io.File
import java.nio.file.Files
import java.util.concurrent.TimeUnit

internal fun workspaceChild(args: Array<String>) {
    check(args.first() == "--workspace-child")
    val owner = ManualBackupWorkspace.open(File(args[1]))
    File(owner.directory, "stage-test.data").writeText("synthetic partial data")
    println(owner.directory.name)
    System.out.flush()
    System.`in`.read()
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
        val childPath = File(root, output.readLine())
        val childFile = File(childPath, "stage-test.data")
        val unrelated = File(cache, "user-data").apply { writeText("preserve") }
        val legacy = File(cache, "ngar-manual-backups").apply { mkdir() }
        val oldStage = File(legacy, "selection-123456.data").apply { writeText("previous fixture") }
        val previouslyShared = File(legacy, "old-share").apply { mkdir() }
        val sharedFile = File(previouslyShared, "receipt.ards").apply { writeText("recipient may still need it") }
        val live = ManualBackupWorkspace.open(cache)
        val liveFile = File(live.directory, "selection-test.data").apply { writeText("live") }
        check(childFile.isFile && liveFile.isFile && !oldStage.exists() && sharedFile.isFile)
        child.destroyForcibly()
        check(child.waitFor(10, TimeUnit.SECONDS))
        val recovered = ManualBackupWorkspace.open(cache)
        check(!childPath.exists() && liveFile.isFile && unrelated.isFile && sharedFile.isFile)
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
