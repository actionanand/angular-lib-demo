package io.ngar.dropboxfixture

import android.app.Notification
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import android.widget.TextView
import androidx.lifecycle.lifecycleScope
import com.actionanand.ar.dropboxsync.*
import com.getcapacitor.BridgeActivity
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.UUID
import java.io.File
import java.util.Random
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

private fun marker(event: String) {
    Log.i("DropboxFixture", "event=$event elapsed_ms=${SystemClock.elapsedRealtime()}")
}

private val webMarkers = setOf(
    "first_start", "history_recovery_done", "notification_granted", "notification_denied", "negative_done",
    "activity_reattached", "reconnected", "reconnected_preview_done", "reconnected_restore_done",
    "detached_preview_begin", "detached_preview_end", "detached_restore_dispatched", "detached_restore_end",
    "restore_done", "interop_done", "reset_review_begin", "reset_review_end",
    "reset_confirm_begin", "reset_confirm_end", "cached_state_begin", "cached_state_end", "cached_state_rejected",
    "recovery_asserted", "remote_change_begin", "remote_change_end", "restart_persist_begin", "restart_persist_end",
    "restart_required", "cold_start",
    "cold_refresh_end", "resume_conflict", "renewed_review_begin", "renewed_review_end", "renewed_confirm_begin",
    "renewed_confirm_end", "manual_suite_begin", "manual_suite_pass", "manual_cold_password_pass",
    "fixture_pass", "fixture_fail",
)

private data class Notes(val entries: List<String>) {
    fun encode() = JSONObject().put("schema", 1).put("notes", JSONArray(entries)).toString().toByteArray()
    companion object {
        fun decode(bytes: ByteArray): Notes {
            val json = JSONObject(bytes.decodeToString())
            require(json.getInt("schema") == 1)
            val notes = json.getJSONArray("notes")
            return Notes(List(notes.length()) { notes.getString(it) })
        }
    }
}

internal class PersistentFixture(context: Context) {
    private val database = object : SQLiteOpenHelper(context, "synthetic-fixture.db", null, 1) {
        override fun onCreate(db: SQLiteDatabase) {
            db.execSQL("CREATE TABLE local (id INTEGER PRIMARY KEY, payload BLOB NOT NULL)")
            db.execSQL("CREATE TABLE remote (id TEXT PRIMARY KEY, revision TEXT NOT NULL, path TEXT UNIQUE COLLATE NOCASE, bytes BLOB NOT NULL, modified INTEGER NOT NULL)")
            putLocal(db, Notes(listOf("Initial தமிழ் संस्कृतम्")))
        }
        override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) =
            error("Unexpected synthetic database version")
    }
    val preferences = context.getSharedPreferences("synthetic-phase", Context.MODE_PRIVATE)
    private val localChanges = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    var rejectRestore = false
    @Volatile var interruptDeletion = false
    @Volatile var reviewDownload = "idle"
    var recreatingPreview: String? = null
    @Volatile var traceReset = false
    @Volatile private var traceRecoverySnapshot = false
    @Volatile private var traceRecoveryEncoding = false
    private var traceRecoveryVerification = false
    // The facade calls encode, protection.encode and decode on the same native thread.
    private val tracingEnvelope = ThreadLocal<Boolean>()

    fun beginRecoveryTrace() {
        traceRecoverySnapshot = true
        traceRecoveryEncoding = true
    }

    private fun putLocal(db: SQLiteDatabase, notes: Notes) {
        val values = ContentValues().apply { put("id", 1); put("payload", notes.encode()) }
        check(db.replaceOrThrow("local", null, values) != -1L)
    }

    private fun readLocal(db: SQLiteDatabase): Notes =
        db.rawQuery("SELECT payload FROM local WHERE id=1", null).use {
            check(it.moveToFirst())
            Notes.decode(it.getBlob(0))
        }

    fun local(): List<String> = readLocal(database.readableDatabase).entries

    fun setLocal(notes: List<String>) {
        putLocal(database.writableDatabase, Notes(notes))
        localChanges.tryEmit(Unit)
    }

    private data class Entry(val file: BackupFile, val bytes: ByteArray)

    private fun entries(db: SQLiteDatabase): List<Entry> =
        db.rawQuery("SELECT id,revision,path,bytes,modified FROM remote", null).use { cursor ->
            buildList {
                while (cursor.moveToNext()) {
                    val bytes = cursor.getBlob(3)
                    add(Entry(BackupFile(cursor.getString(0), cursor.getString(1), cursor.getString(2),
                        bytes.size.toLong(), DropboxContentHash.of(bytes), cursor.getLong(4)), bytes))
                }
            }
        }

    fun files(): List<BackupFile> = entries(database.readableDatabase).map { it.file }

    fun removeFixtureFile(id: String) {
        check(database.writableDatabase.delete("remote", "id = ?", arrayOf(id)) == 1)
    }


    fun read(file: BackupFile, limit: Long): ByteArray {
        val entry = entries(database.readableDatabase).singleOrNull { it.file == file }
            ?: throw SyncException(SyncError.REMOTE_CHANGED)
        if (entry.bytes.size.toLong() > limit) throw SyncException(SyncError.TOO_LARGE)
        return entry.bytes
    }

    fun create(path: String, bytes: ByteArray): BackupFile {
        val db = database.writableDatabase
        val modified = maxOf(System.currentTimeMillis(), (files().maxOfOrNull { it.modifiedAtMillis } ?: 0L) + 1)
        val file = BackupFile(UUID.randomUUID().toString(), UUID.randomUUID().toString(), path, bytes.size.toLong(),
            DropboxContentHash.of(bytes), modified)
        val values = ContentValues().apply {
            put("id", file.id); put("revision", file.revision); put("path", path); put("bytes", bytes); put("modified", modified)
        }
        db.insertOrThrow("remote", null, values)
        return file
    }

    fun remoteEdit(id: String) {
        val values = ContentValues().apply { put("revision", UUID.randomUUID().toString()) }
        check(database.writableDatabase.update("remote", values, "id=?", arrayOf(id)) == 1)
    }

    private val remote = object : BackupRemote {
        override suspend fun list(): List<BackupFile> {
            if (traceRecoveryVerification) {
                traceRecoveryVerification = false
                marker("recovery_verify_end")
            }
            return traced("remote_list") { files() }
        }
        override suspend fun download(file: BackupFile, limit: Long): ByteArray {
            if (reviewDownload == "armed") {
                reviewDownload = "waiting"
                try {
                    withTimeout(40_000) { awaitCancellation() }
                } catch (error: TimeoutCancellationException) {
                    reviewDownload = "timed-out"
                    throw error
                } catch (error: CancellationException) {
                    reviewDownload = "cancelled"
                    throw error
                }
            }
            return traced("recovery_download") { read(file, limit) }
        }
        override suspend fun uploadNew(path: String, bytes: ByteArray): BackupFile {
            val file = traced("recovery_upload") { create(path, bytes) }
            if (traceReset) {
                traceRecoveryVerification = true
                marker("recovery_verify_begin")
            }
            return file
        }
        override suspend fun deleteIfCurrent(file: BackupFile) {
            marker("reset_delete_entered")
            if (interruptDeletion) {
                interruptDeletion = false
                marker("reset_delete_interrupted")
                throw SyncException(SyncError.NETWORK)
            }
            if (database.writableDatabase.delete("remote", "id=? AND revision=?", arrayOf(file.id, file.revision)) != 1) {
                throw SyncException(SyncError.REMOTE_CHANGED)
            }
            marker("reset_delete_committed")
        }
    }

    private inline fun <T> traced(event: String, action: () -> T): T {
        if (!traceReset) return action()
        marker("${event}_begin")
        return action().also { marker("${event}_end") }
    }

    private val adapter = object : BackupDataAdapter<Notes> {
        override val changes = localChanges
        override suspend fun snapshot(): Notes {
            if (!traceRecoverySnapshot) return readLocal(database.readableDatabase)
            traceRecoverySnapshot = false
            return traced("recovery_snapshot") { readLocal(database.readableDatabase) }
        }

        override fun encode(data: Notes): ByteArray {
            if (!traceRecoveryEncoding) return data.encode()
            traceRecoveryEncoding = false
            val payload = traced("recovery_encode") { data.encode() }
            tracingEnvelope.set(true)
            marker("recovery_envelope_begin")
            return payload
        }

        override fun decode(bytes: ByteArray): Notes {
            if (tracingEnvelope.get() == true) {
                tracingEnvelope.remove()
                marker("recovery_envelope_end")
            }
            return Notes.decode(bytes)
        }
        override fun validate(data: Notes) { require(data.entries.size <= 64 && data.entries.all { it.length <= 500 }) }
        override fun fingerprint(data: Notes) = DropboxContentHash.of(data.encode())
        override fun isEmpty(data: Notes) = data.entries.isEmpty()
        override suspend fun previewRestore(current: Notes, incoming: Notes) =
            RestorePreview("Synthetic notes", listOf("${current.entries.size} local", "${incoming.entries.size} incoming"), canMerge = true)

        override suspend fun applyRestore(incoming: Notes, mode: RestoreMode, guard: RestoreGuard): RestoreReport {
            val db = database.writableDatabase
            db.beginTransaction()
            try {
                val current = readLocal(db)
                guard.check(fingerprint(current))
                val next = if (mode == RestoreMode.MERGE) Notes((current.entries + incoming.entries).distinct()) else incoming
                putLocal(db, next)
                if (rejectRestore) {
                    rejectRestore = false
                    throw SyncException(SyncError.CAPACITY_OR_ADAPTER)
                }
                db.setTransactionSuccessful()
                return RestoreReport(next != current, "Synthetic notes restored")
            } finally {
                db.endTransaction()
            }
        }
    }

    val sync: DropboxSync<*> = DropboxSync.initialize(context, DropboxSyncConfig(
        appName = "Fixture", storageNamespace = "persistent", managedDirectory = "/persistent",
        backupFilePrefix = "Fixture", backupFileExtension = "ards", passwordProtectionEnabled = true,
        compressionEnabled = true, requireEncryptedRestore = true, maxDecodedBackupBytes = 512L * 1024,
        retentionScope = RetentionScope.MANAGED_DIRECTORY
    ), adapter, demonstrationRemote = remote)
}

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(FixtureControls::class.java)
        super.onCreate(savedInstanceState)
    }
}

/** Installed only in the synthetic fixture APK. */
@CapacitorPlugin(name = "FixtureControls")
class FixtureControls : Plugin() {
    @PluginMethod
    fun action(call: PluginCall) {
        val application = context.applicationContext as FixtureApplication
        val fixture = application.endToEnd
        val result = try {
            when (call.getString("action")) {
                "mark" -> {
                    val event = requireNotNull(call.getString("event"))
                    require(event in webMarkers)
                    if (event == "reset_review_begin" || event == "cold_start") fixture.traceReset = true
                    if (event == "reset_confirm_begin") fixture.beginRecoveryTrace()
                    if (event == "fixture_pass") check(fixture.preferences.edit().putBoolean("webviewComplete", true).commit())
                    marker(event)
                    JSObject()
                }
                "local" -> JSObject().put("notes", JSArray(fixture.local()))
                "write" -> {
                    val notes = requireNotNull(call.getArray("notes"))
                    fixture.setLocal(List(notes.length()) { notes.getString(it) })
                    JSObject()
                }
                "rejectRestore" -> JSObject().also { fixture.rejectRestore = true }
                "interruptDeletion" -> JSObject().also { fixture.interruptDeletion = true }
                "holdReviewDownload" -> JSObject().also { fixture.reviewDownload = "armed" }
                "reviewDownload" -> JSObject().put("state", fixture.reviewDownload)
                "recreateForPreview" -> JSObject().also {
                    fixture.recreatingPreview = requireNotNull(call.getString("id"))
                    val current = requireNotNull(activity)
                    current.runOnUiThread { current.recreate() }
                }
                "historyFailFirst" -> JSObject().also { application.historyRemote.failListing = SyncError.NETWORK }
                "historyRateLimit" -> JSObject().also { application.historyRemote.failListing = SyncError.RATE_LIMITED }
                "historyHoldListing" -> JSObject().also { application.historyRemote.listingGate = CompletableDeferred() }
                "historyHostAccess" -> JSObject().also { application.setHistoryAccess(call.getBoolean("allowed", false) == true) }
                "historyHoldDiscovery" -> {
                    application.historyRemote.listingGate = CompletableDeferred()
                    val discovery = application.historySync.startDiscovery()
                    check(discovery is SyncResult.Success)
                    JSObject().put("id", discovery.value.id)
                }
                "historyReleaseListing" -> JSObject().also {
                    val gate = application.historyRemote.listingGate
                    application.historyRemote.listingGate = null
                    gate?.complete(Unit)
                }
                "historyStats" -> JSObject().put("listings", application.historyRemote.listings.get())
                    .put("uploads", application.historyRemote.uploads.get())
                "remoteEdit" -> JSObject().also { fixture.remoteEdit(requireNotNull(call.getString("id"))) }
                "removeFixtureFile" -> JSObject().also { fixture.removeFixtureFile(requireNotNull(call.getString("id"))) }
                "list" -> JSObject().put("files", JSArray(fixture.files().map(::fileJson)))
                "read" -> {
                    val file = fixture.files().single { it.id == call.getString("id") && it.revision == call.getString("revision") }
                    JSObject().put("bytes", Base64.encodeToString(fixture.read(file, 65536), Base64.NO_WRAP))
                }
                "create" -> fileJson(fixture.create(requireNotNull(call.getString("path")),
                    Base64.decode(requireNotNull(call.getString("bytes")), Base64.NO_WRAP)))
                "phase" -> JSObject().put("session", fixture.preferences.getString("session", null) ?: JSONObject.NULL)
                    .put("manualBenchmark", activity?.intent?.getBooleanExtra("manual_webview_benchmark", false) == true)
                    .put("preview", fixture.recreatingPreview ?: JSONObject.NULL).also { fixture.recreatingPreview = null }
                "record" -> JSObject().also {
                    check(fixture.preferences.edit().putString("session", call.getString("session")).commit())
                }
                else -> error("Unknown fixture action")
            }
        } catch (error: Exception) {
            call.reject(error.message ?: "Fixture action failed")
            return
        }
        call.resolve(result)
    }

    private fun fileJson(file: BackupFile) = JSObject().put("id", file.id).put("revision", file.revision)
        .put("path", file.path).put("size", file.size).put("contentHash", file.contentHash)
        .put("modifiedAt", java.time.Instant.ofEpochMilli(file.modifiedAtMillis).toString())
}

/** Starts and observes WorkManager without loading a Capacitor Activity or WebView. */
class WorkerActivity : androidx.activity.ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val result = TextView(this).apply { text = "Running synthetic Worker" }
        setContentView(result)
        if (intent.getBooleanExtra("large_file", false)) {
            lifecycleScope.launch {
                try {
                    val stored = verifyLargeFile()
                    Log.i("DropboxFixture", "large_file_pass stored_bytes=$stored")
                    result.text = "DROPBOX_LARGE_FILE_PASS"
                } catch (error: Exception) {
                    result.text = "DROPBOX_FIXTURE_FAIL Large file"
                    Log.i("DropboxFixture", "large_file_failed type=${error.javaClass.simpleName}")
                }
            }
            return
        }
        marker("worker_started")
        lifecycleScope.launch {
            try {
                val host = application as FixtureApplication
                val fixture = host.endToEnd
                if (intent.getBooleanExtra("verify_waiting_notices", false)) {
                    verifyWaitingNotices(host)
                    marker("recovered_waiting_pass")
                }
                val sync = fixture.sync
                check(sync.refreshConnection() is SyncResult.Success)
                val before = fixture.files().map { it.id }.toSet()
                val lastVerified = sync.state.value.lastSuccessAt
                fixture.setLocal(listOf("WorkManager தமிழ்"))
                check(sync.enqueueSync() is SyncResult.Success)
                marker("worker_enqueued")
                repeat(intent.getIntExtra("timeout_seconds", 150).coerceIn(15, 600)) {
                    if (fixture.files().any { it.id !in before } && sync.state.value.lastSuccessAt?.let {
                            lastVerified == null || it > lastVerified
                        } == true) {
                        result.text = "DROPBOX_WORKER_PASS"
                        marker("worker_pass")
                        return@launch
                    }
                    delay(1000)
                }
                error("Timed out waiting for verified backup")
            } catch (error: Exception) {
                result.text = "DROPBOX_FIXTURE_FAIL Worker"
                marker("fixture_fail")
            }
        }
    }

    private suspend fun verifyWaitingNotices(host: FixtureApplication) {
        val notifications = getSystemService(NotificationManager::class.java)
        fun waiting() = notifications.activeNotifications.filter { it.id in fixtureWaitingIds }.associateBy { it.id }
        val before = host.endToEnd.files()
        withTimeout(15_000) {
            while (true) {
                val active = waiting()
                if (active.keys == setOf(dismissWaitingId, revokeWaitingId) && active.values.none { it.tag == fixtureWaitingTag }) break
                delay(100)
            }
        }
        val recovered = waiting()
        check(recovered.values.all {
            it.notification.flags and Notification.FLAG_ONGOING_EVENT == 0 && it.notification.actions.isNullOrEmpty() &&
                it.notification.deleteIntent != null
        })
        marker("recovered_waiting_reconciled")
        val dismissed = recovered.getValue(dismissWaitingId)
        notifications.cancel(dismissed.tag, dismissed.id)
        dismissed.notification.deleteIntent.send()
        withTimeout(5_000) { while (waiting().keys != setOf(revokeWaitingId)) delay(100) }
        marker("recovered_waiting_dismissed")
        host.setHistoryAccess(false)
        withTimeout(10_000) { while (waiting().isNotEmpty()) delay(100) }
        marker("recovered_waiting_revoked")
        check(host.endToEnd.files() == before)
    }

    /** Disk-backed synthetic provider. It validates the facade's file path, independent of the Dropbox SDK transport. */
    private suspend fun verifyLargeFile(): Long {
        val source = File.createTempFile("large-source", ".bin", cacheDir)
        val uploaded = File.createTempFile("large-remote", ".bin", cacheDir)
        try {
            val fingerprint = withContext(Dispatchers.IO) {
                val random = Random(150L)
                val chunk = ByteArray(1024 * 1024)
                source.outputStream().buffered().use { output ->
                    repeat(129) { random.nextBytes(chunk); output.write(chunk) }
                }
                source.inputStream().use { DropboxContentHash.of(it) }
            }
            var local = fingerprint
            var receipt: BackupFile? = null
            val adapter = object : FileBackupDataAdapter<String> {
                override suspend fun snapshot(): String = local
                override suspend fun encodeTo(data: String, destination: File) {
                    check(data == fingerprint)
                    source.copyTo(destination, overwrite = true)
                }
                override suspend fun decodeFrom(source: File) = source.inputStream().use { DropboxContentHash.of(it) }
                override fun validate(data: String) { check(data.isEmpty() || data == fingerprint) }
                override fun fingerprint(data: String) = data.ifEmpty { "empty" }
                override fun isEmpty(data: String) = data.isEmpty()
                override suspend fun previewRestore(current: String, incoming: String) = RestorePreview("Synthetic file")
                override suspend fun applyRestore(incoming: String, mode: RestoreMode, guard: RestoreGuard): RestoreReport {
                    guard.check(fingerprint(local))
                    local = incoming
                    return RestoreReport(changed = true, summary = "Verified synthetic file")
                }
            }
            val remote = object : FileBackupRemote {
                override fun temporaryBackup() = File.createTempFile("fixture-part", ".bin", cacheDir)
                override suspend fun list() = listOfNotNull(receipt)
                override suspend fun download(file: BackupFile, limit: Long): ByteArray = error("Expected file download")
                override suspend fun uploadNew(path: String, bytes: ByteArray): BackupFile = error("Expected file upload")
                override suspend fun downloadTo(file: BackupFile, limit: Long, destination: File) {
                    check(file == receipt && uploaded.length() <= limit)
                    uploaded.copyTo(destination, overwrite = true)
                }
                override suspend fun uploadNew(path: String, source: File): BackupFile {
                    check(receipt == null)
                    source.copyTo(uploaded, overwrite = true)
                    return BackupFile("large-file", "v1", path, uploaded.length(),
                        uploaded.inputStream().use { DropboxContentHash.of(it) }, System.currentTimeMillis()).also { receipt = it }
                }
                override suspend fun replaceIfCurrent(file: BackupFile, source: File): BackupFile = error("Unexpected replacement")
                override suspend fun deleteIfCurrent(file: BackupFile) = error("Unexpected deletion")
            }
            val sync = DropboxSync.initialize(applicationContext, DropboxSyncConfig(
                appName = "Large file fixture", storageNamespace = "large-file-fixture", managedDirectory = "/large-file",
                backupFilePrefix = "Fixture", compressionEnabled = true
            ), adapter, demonstrationRemote = remote)
            marker("large_file_connect")
            check(sync.connect(this) is SyncResult.Success)
            marker("large_file_backup")
            check(sync.manualBackup() is SyncResult.Success)
            val file = requireNotNull(receipt)
            check(file.size > 128L * 1024 * 1024)
            marker("large_file_unchanged_sync")
            check(sync.syncNow() is SyncResult.Success && receipt == file)
            local = ""
            marker("large_file_preview")
            val review = sync.previewCurrentRestore(file)
            check(review is SyncResult.Success)
            marker("large_file_restore")
            check(sync.restore(review.value, RestoreMode.REPLACE) is SyncResult.Success && local == fingerprint)
            return file.size
        } finally {
            source.delete()
            uploaded.delete()
        }
    }
}
