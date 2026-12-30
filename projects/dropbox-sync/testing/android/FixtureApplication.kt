package io.ngar.dropboxfixture

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import com.actionanand.ar.dropboxsync.*
import io.github.actionanand.ngar.dropboxsync.DropboxSyncApplication
import java.io.File
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout

class FixtureApplication : DropboxSyncApplication() {
    private val historyConfig = DropboxSyncConfig(
        appName = "Fixture", storageNamespace = "fixture", managedDirectory = "/fixture",
        backupFilePrefix = "Fixture", backupFileExtension = "ards"
    )

    override fun onCreate() {
        super.onCreate()
        val config = if (getSharedPreferences("synthetic-phase", MODE_PRIVATE).getBoolean("webviewComplete", false) &&
            Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED &&
            getSystemService(NotificationManager::class.java).areNotificationsEnabled()) {
            // A dedicated namespace with automatic backup disabled has no cold connection to refresh.
            historyConfig.copy(storageNamespace = "waiting-fixture", enabled = false).also(::seedWaitingNotifications)
        } else historyConfig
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
        historySync = DropboxSync.initialize(this, config, codec, demonstrationRemote = historyRemote)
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
        if (!allowed) dropboxRegistry.revokeDropboxAccess(historySync.config.storageNamespace)
    }

    // Model persisted 1.6.x notices on the first scan, before either facade initializes.
    @android.annotation.SuppressLint("MissingPermission") // Called after checking the runtime permission in onCreate.
    private fun seedWaitingNotifications(config: DropboxSyncConfig) {
        val notifications = getSystemService(NotificationManager::class.java)
        val channel = BackupOperationOptions.NOTIFICATION_CHANNEL_ID
        notifications.createNotificationChannel(NotificationChannel(channel, "Synthetic backup", NotificationManager.IMPORTANCE_LOW))
        fun digest(value: String) = MessageDigest.getInstance("SHA-256")
            .digest(value.toByteArray()).joinToString("") { "%02x".format(it) }
        val workId = with(config) {
            digest(listOf("$packageName/$storageNamespace/demo", appKey, dropboxDirectory, backupFilePrefix,
                backupFileExtension).joinToString("\u0000"))
        }
        // Fixture-only copy of the published 1.6.2 notice scope for this one synthetic facade.
        val scope = digest("work-v2/$workId")
        val now = System.currentTimeMillis()
        for (id in fixtureWaitingIds) {
            val payload = Bundle().apply {
                putString("ar.operation", "synthetic-wait-$id")
                putString("ar.operation.kind", "waiting")
                putString("ar.operation.scope", scope)
                if (id == expiredWaitingId || id == orphanedWaitingId) {
                    putString("ar.operation.work.request", UUID.randomUUID().toString())
                    putInt("ar.operation.work.attempts", 1)
                    putString("ar.operation.work.schedule", "obsolete synthetic schedule")
                }
                if (id == expiredWaitingId) {
                    putLong("ar.operation.work.window", now - 60_000)
                    putLong("ar.operation.work.deadline", now - 30_000)
                }
            }
            notifications.notify(fixtureWaitingTag, id, Notification.Builder(this, channel)
                .setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle("Synthetic waiting backup")
                .setOngoing(true).setExtras(payload).build())
        }
        val deadline = SystemClock.elapsedRealtime() + 2_000
        while (SystemClock.elapsedRealtime() < deadline) {
            val posted = notifications.activeNotifications.filter { it.tag == fixtureWaitingTag }.map { it.id }
            if (posted.containsAll(fixtureWaitingIds)) return
            SystemClock.sleep(20)
        }
        error("Synthetic waiting notifications were not posted before startup")
    }
}

internal const val fixtureWaitingTag = "synthetic-waiting"
internal const val dismissWaitingId = 7101
internal const val revokeWaitingId = 7102
internal const val expiredWaitingId = 7103
internal const val orphanedWaitingId = 7104
internal val fixtureWaitingIds = listOf(dismissWaitingId, revokeWaitingId, expiredWaitingId, orphanedWaitingId)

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
