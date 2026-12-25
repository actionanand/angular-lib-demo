package io.ngar.dropboxfixture

import com.actionanand.ar.dropboxsync.*
import io.github.actionanand.ngar.dropboxsync.DropboxSyncApplication
import java.io.File
import java.util.UUID
import kotlinx.coroutines.runBlocking

class FixtureApplication : DropboxSyncApplication() {
    override fun onCreate() {
        super.onCreate()
        val store = PreparedSnapshotStore(this, "fixture")
        runBlocking { store.markSourceRevision("source-1") }
        val codec = object : FileBackupDataAdapter<String>, BackupUploadObserver by store.uploadObserver() {
            override suspend fun snapshot(): String {
                val state = store.status()
                if (state.isStale || state.staged == null) throw SyncException(SyncError.LOCAL_CHANGED)
                return state.staged!!.sourceRevision
            }
            override suspend fun encodeTo(data: String, destination: File) {
                check(store.copyCurrentTo(destination).sourceRevision == data)
            }
            override suspend fun decodeFrom(source: File): String = source.readText()
            override fun validate(data: String) { require(data == "source-1") }
            override fun fingerprint(data: String) = data
            override fun isEmpty(data: String) = data.isEmpty()
            override suspend fun previewRestore(current: String, incoming: String) =
                RestorePreview("Synthetic snapshot", canReplace = false)
            override suspend fun applyRestore(incoming: String, mode: RestoreMode, guard: RestoreGuard): RestoreReport =
                throw SyncException(SyncError.INVALID_SELECTION)
        }
        val sync = DropboxSync.initialize(this, DropboxSyncConfig(
            appName = "Fixture", storageNamespace = "fixture", managedDirectory = "/fixture",
            backupFilePrefix = "Fixture", backupFileExtension = "ards"
        ), codec, demonstrationRemote = FixtureRemote(cacheDir))
        dropboxRegistry.register(sync, store, allowRestore = true)
        endToEnd = PersistentFixture(this)
        endToEnd.sync.configureOperations(BackupOperationOptions(allowBackgroundRestore = true))
        dropboxRegistry.register(endToEnd.sync, allowRestore = true, allowPasswordReset = true)
    }

    internal lateinit var endToEnd: PersistentFixture
        private set
}

private class FixtureRemote(private val cache: File) : FileBackupRemote {
    private val files = LinkedHashMap<BackupFile, ByteArray>()
    override fun temporaryBackup(): File = File.createTempFile("fixture", ".bak", cache)
    override suspend fun list(): List<BackupFile> = files.keys.toList()
    override suspend fun download(file: BackupFile, limit: Long): ByteArray {
        val bytes = files[file] ?: throw SyncException(SyncError.REMOTE_CHANGED)
        if (bytes.size.toLong() > limit) throw SyncException(SyncError.TOO_LARGE)
        return bytes
    }
    override suspend fun downloadTo(file: BackupFile, limit: Long, destination: File) {
        destination.writeBytes(download(file, limit))
    }
    override suspend fun uploadNew(path: String, bytes: ByteArray): BackupFile {
        val entry = BackupFile(UUID.randomUUID().toString(), UUID.randomUUID().toString(), path,
            bytes.size.toLong(), DropboxContentHash.of(bytes), System.currentTimeMillis())
        files[entry] = bytes
        return entry
    }
    override suspend fun uploadNew(path: String, source: File): BackupFile = uploadNew(path, source.readBytes())
    override suspend fun replaceIfCurrent(file: BackupFile, source: File): BackupFile =
        throw SyncException(SyncError.REMOTE_CHANGED)
    override suspend fun deleteIfCurrent(file: BackupFile) {
        throw SyncException(SyncError.PERMISSION)
    }
}
