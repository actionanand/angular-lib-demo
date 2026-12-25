package io.ngar.dropboxfixture

import com.actionanand.ar.dropboxsync.*
import io.github.actionanand.ngar.dropboxsync.DropboxSyncApplication
import java.io.File
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout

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
        historyRemote = FixtureRemote(cacheDir)
        historySync = DropboxSync.initialize(this, DropboxSyncConfig(
            appName = "Fixture", storageNamespace = "fixture", managedDirectory = "/fixture",
            backupFilePrefix = "Fixture", backupFileExtension = "ards"
        ), codec, demonstrationRemote = historyRemote)
        historySync.configureOperations(BackupOperationOptions(isAuthorized = historyAuthorized::get))
        dropboxRegistry.register(historySync, store, allowRestore = true)
        endToEnd = PersistentFixture(this)
        endToEnd.sync.configureOperations(BackupOperationOptions(foregroundWaitMillis = 0, allowBackgroundRestore = true))
        dropboxRegistry.register(endToEnd.sync, allowRestore = true, allowPasswordReset = true)
    }

    internal lateinit var endToEnd: PersistentFixture
        private set
    internal lateinit var historyRemote: FixtureRemote
        private set
    internal lateinit var historySync: DropboxSync<String>
        private set
    private val historyAuthorized = AtomicBoolean(true)

    internal fun setHistoryAccess(allowed: Boolean) {
        historyAuthorized.set(allowed)
        if (!allowed) dropboxRegistry.revokeDropboxAccess("fixture")
    }
}

internal class FixtureRemote(private val cache: File) : FileBackupRemote {
    private val files = LinkedHashMap<BackupFile, ByteArray>()
    val listings = AtomicInteger()
    val uploads = AtomicInteger()
    @Volatile var failListing: SyncError? = null
    @Volatile var listingGate: CompletableDeferred<Unit>? = null
    override fun temporaryBackup(): File = File.createTempFile("fixture", ".bak", cache)
    override suspend fun list(): List<BackupFile> {
        listings.incrementAndGet()
        failListing?.let {
            failListing = null
            throw SyncException(it, if (it == SyncError.RATE_LIMITED) 30_000 else null)
        }
        listingGate?.let { withTimeout(15_000) { it.await() } }
        return files.keys.toList()
    }
    override suspend fun download(file: BackupFile, limit: Long): ByteArray {
        val bytes = files[file] ?: throw SyncException(SyncError.REMOTE_CHANGED)
        if (bytes.size.toLong() > limit) throw SyncException(SyncError.TOO_LARGE)
        return bytes
    }
    override suspend fun downloadTo(file: BackupFile, limit: Long, destination: File) {
        destination.writeBytes(download(file, limit))
    }
    override suspend fun uploadNew(path: String, bytes: ByteArray): BackupFile {
        uploads.incrementAndGet()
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
