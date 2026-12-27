package io.github.actionanand.ngar.manualbackup

import java.io.File
import java.io.IOException
import java.nio.channels.FileChannel
import java.nio.channels.FileLock
import java.nio.channels.OverlappingFileLockException
import java.nio.file.Files
import java.nio.file.LinkOption.NOFOLLOW_LINKS
import java.nio.file.StandardOpenOption.CREATE
import java.nio.file.StandardOpenOption.WRITE
import java.util.UUID

/** Owns private bridge files until all operations (including dispatched saves) have drained. */
internal class ManualBackupWorkspace private constructor(
    private val root: File,
    val directory: File,
    private val lease: FileChannel,
    private val lock: FileLock,
) {
    fun close() = withRegistry(root) {
        try { lock.close() } finally { lease.close() }
        removeTree(directory)
    }

    companion object {
        const val DIRECTORY = "ngar-manual-work"
        private const val LEASE = ".lease"
        private val sessionName = Regex("session-[a-f0-9-]{36}")
        private val oldStageName = Regex("(?:stage|selection)--?[0-9]+\\.data")

        fun open(cache: File): ManualBackupWorkspace {
            val root = File(cache.canonicalFile, DIRECTORY)
            return withRegistry(root) {
                root.listFiles()?.filter { sessionName.matches(it.name) && Files.isDirectory(it.toPath(), NOFOLLOW_LINKS) }
                    ?.forEach(::reclaim)
                // Only the pre-lease staging filenames are known to be unshared. Existing
                // export directories may hold a URI that was already granted to a recipient.
                val oldRoot = File(cache.canonicalFile, "ngar-manual-backups")
                if (Files.isDirectory(oldRoot.toPath(), NOFOLLOW_LINKS)) {
                    oldRoot.listFiles()?.filter { oldStageName.matches(it.name) && Files.isRegularFile(it.toPath(), NOFOLLOW_LINKS) }
                        ?.forEach { try { Files.deleteIfExists(it.toPath()) } catch (_: IOException) { /* Retry at next open. */ } }
                }
                val directory = File(root, "session-${UUID.randomUUID()}")
                Files.createDirectory(directory.toPath())
                val lease = FileChannel.open(File(directory, LEASE).toPath(), CREATE, WRITE, NOFOLLOW_LINKS)
                try { ManualBackupWorkspace(root, directory, lease, lease.lock()) }
                catch (error: Exception) { lease.close(); throw error }
            }
        }

        private fun reclaim(directory: File) {
            val marker = File(directory, LEASE).toPath()
            try {
                // The registry excludes directories partway through creation. A missing lease
                // is possible after process death before publication or after partial deletion.
                val available = FileChannel.open(marker, CREATE, WRITE, NOFOLLOW_LINKS).use { channel ->
                    channel.tryLock()?.use { true } ?: false
                }
                if (available) removeTree(directory)
            } catch (_: OverlappingFileLockException) { /* Another live plugin in this process. */ }
            catch (_: IOException) { /* Retry inaccessible entries at the next open. */ }
        }

        @Synchronized private fun <T> withRegistry(root: File, action: () -> T): T {
            if (!root.mkdir() && !Files.isDirectory(root.toPath(), NOFOLLOW_LINKS)) throw IOException("Private workspace unavailable")
            return FileChannel.open(File(root, ".registry").toPath(), CREATE, WRITE, NOFOLLOW_LINKS).use { registry ->
                registry.lock().use { action() }
            }
        }

        private fun removeTree(directory: File) {
            // Files.walk does not follow symlinks. Remove the lease last, allowing a failed
            // cleanup to remain discoverable without ever traversing a linked target.
            try {
                Files.walk(directory.toPath()).use { entries ->
                    entries.sorted(Comparator.reverseOrder()).forEach { Files.deleteIfExists(it) }
                }
            } catch (_: IOException) { /* Retry on the next workspace open. */ }
            catch (_: java.io.UncheckedIOException) { /* Directory contents became unavailable. */ }
        }
    }
}
