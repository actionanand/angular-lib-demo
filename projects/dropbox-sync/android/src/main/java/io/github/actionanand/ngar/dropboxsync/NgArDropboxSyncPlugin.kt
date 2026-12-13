package io.github.actionanand.ngar.dropboxsync

import android.util.Base64
import com.actionanand.ar.dropboxsync.BackupFile
import com.actionanand.ar.dropboxsync.BackupSchedule
import com.actionanand.ar.dropboxsync.BackupFrequency
import com.actionanand.ar.dropboxsync.BackupNetwork
import com.actionanand.ar.dropboxsync.ConnectionStatus
import com.actionanand.ar.dropboxsync.DropboxSync
import com.actionanand.ar.dropboxsync.SyncResult
import com.actionanand.ar.dropboxsync.PreparedSnapshotStore
import com.actionanand.ar.dropboxsync.DropboxContentHash
import com.actionanand.ar.dropboxsync.SyncException
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.Instant
import java.time.LocalTime
import java.time.DayOfWeek
import java.util.Locale
import java.io.File
import java.util.UUID

/** Implement on the Android Application, with process-scoped instances registered in onCreate. */
interface DropboxSyncHost {
    fun dropboxSync(namespace: String): DropboxSync<*>?
    fun preparedDropboxSnapshots(namespace: String): PreparedSnapshotStore? = null
}

@CapacitorPlugin(name = "NgArDropboxSync")
class NgArDropboxSyncPlugin : Plugin() {
    private data class Transfer(
        val id: String, val namespace: String, val revision: String, val format: String,
        val bytes: Int, val hash: String, val file: File, var received: Int = 0,
    )

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var authorizing: DropboxSync<*>? = null
    private var transfer: Transfer? = null
    private var staging = false

    @PluginMethod
    fun bridgePrivacy(call: PluginCall) {
        call.resolve(JSObject().put("private", !bridge.config.isLoggingEnabled))
    }

    @PluginMethod
    fun connect(call: PluginCall) = withSync(call) { sync, _ ->
        val current = activity ?: return@withSync call.reject("Android Activity unavailable", "SETUP_REQUIRED")
        when (val result = sync.connect(current)) {
            is SyncResult.Success -> {
                authorizing = sync
                call.resolve()
            }
            is SyncResult.Failure -> reject(call, result)
        }
    }

    override fun handleOnResume() {
        val sync = authorizing ?: return
        authorizing = null
        scope.launch {
            val result = sync.finishAuthorization()
            if (result is SyncResult.Failure) {
                notifyListeners("authorization", JSObject().put("code", result.error.name))
            } else {
                notifyListeners("authorization", JSObject())
            }
        }
    }

    @PluginMethod
    fun state(call: PluginCall) = withSync(call) { sync, namespace ->
        // The facade persists a pending marker. It can report lost SDK state after process recreation.
        if (sync !== authorizing) {
            val finished = sync.finishAuthorization()
            if (finished is SyncResult.Failure) return@withSync reject(call, finished)
        }
        val refreshed = sync.refreshConnection()
        if (refreshed is SyncResult.Failure) return@withSync reject(call, refreshed)
        val state = sync.state.value
        val verified = state.connection.status == ConnectionStatus.VERIFIED
        val account = if (verified) {
            JSObject().put("id", "android:" + namespace).put("name", state.connection.accountName ?: "")
        } else JSONObject.NULL
        val files = if (verified) {
            when (val result = sync.listBackups()) {
                is SyncResult.Success -> result.value
                is SyncResult.Failure -> return@withSync reject(call, result)
            }
        } else emptyList()
        call.resolve(JSObject().put("account", account).put("backups", JSArray(files.map(::backupDto)))
            .put("lastVerified", state.lastSuccessAt?.let { Instant.ofEpochMilli(it).toString() } ?: JSONObject.NULL))
    }

    @PluginMethod
    fun disconnect(call: PluginCall) = withSync(call) { sync, _ ->
        when (val result = sync.disconnect()) {
            is SyncResult.Success -> call.resolve()
            is SyncResult.Failure -> reject(call, result)
        }
    }

    @PluginMethod
    fun backup(call: PluginCall) = withSync(call) { sync, _ ->
        val result = if (call.getBoolean("force", false) == true) sync.manualBackup() else sync.syncNow()
        when (result) {
            is SyncResult.Success -> {
                when (result.value.check.decision.name) {
                    "CONFLICT", "RESTORE_AVAILABLE" -> call.reject("Backup requires review", "REMOTE_CHANGED")
                    else -> call.resolve()
                }
            }
            is SyncResult.Failure -> reject(call, result)
        }
    }

    @PluginMethod
    fun cancel(call: PluginCall) = withSync(call) { sync, _ ->
        sync.cancelActiveTransfer()
        call.resolve()
    }

    @PluginMethod
    fun schedule(call: PluginCall) = withSync(call) { sync, _ ->
        val frequency = BackupFrequency.valueOf(call.getString("frequency", "").orEmpty().uppercase(Locale.ROOT))
        val network = BackupNetwork.valueOf(call.getString("network", "").orEmpty().uppercase(Locale.ROOT))
        val time = LocalTime.parse(call.getString("time", "03:00"))
        val weekday = DayOfWeek.of(call.getInt("weekday", 7) ?: 7)
        when (val result = sync.setSchedule(BackupSchedule(frequency, time, weekday, network))) {
            is SyncResult.Success -> call.resolve()
            is SyncResult.Failure -> reject(call, result)
        }
    }

    @PluginMethod
    fun password(call: PluginCall) = withSync(call) { sync, _ ->
        if (bridge.config.isLoggingEnabled) return@withSync call.reject("Disable Capacitor bridge logging", "SETUP_REQUIRED")
        val password = call.getString("password").orEmpty().toCharArray()
        val next = call.getString("next").orEmpty().toCharArray()
        val confirmation = call.getString("confirmation").orEmpty().toCharArray()
        try {
            when (call.getString("action")) {
                "create" -> resolvePassword(call, sync.createBackupPassword(password, confirmation))
                "unlock" -> resolvePassword(call, sync.unlockBackupPassword(password))
                "rotate" -> resolvePassword(call, sync.changeBackupPassword(password, next, confirmation))
                else -> call.reject("Unsupported password action", "PASSWORD_POLICY")
            }
        } finally {
            password.fill('\u0000')
            next.fill('\u0000')
            confirmation.fill('\u0000')
        }
    }

    @PluginMethod
    fun beginSnapshot(call: PluginCall) = withSync(call) { _, namespace ->
        if (bridge.config.isLoggingEnabled) return@withSync call.reject("Disable Capacitor bridge logging", "SETUP_REQUIRED")
        if (transfer != null || staging) return@withSync call.reject("Snapshot transfer already active", "BUSY")
        val revision = call.getString("revision")
        val format = call.getString("format")
        val length = call.getInt("length")
        val hash = call.getString("contentHash")
        if (revision.isNullOrBlank() || revision.length > 512 || format?.matches(Regex("[A-Za-z0-9_.-]{1,80}")) != true ||
            length == null || length !in 1..(64 * 1024 * 1024) || hash?.matches(Regex("[a-f0-9]{64}")) != true
        ) return@withSync call.reject("Invalid snapshot metadata", "INVALID_BACKUP")
        val store = prepared(namespace) ?: return@withSync call.reject("Missing prepared snapshot store", "SETUP_REQUIRED")
        staging = true
        try {
            // The native host must mark revisions before staging. The bridge never sets the source revision.
            if (store.status().latestSourceRevision != revision) {
                return@withSync call.reject("Snapshot source changed", "LOCAL_CHANGED")
            }
            val file = File.createTempFile("ngar-dropbox-", ".stage", context.cacheDir)
            val id = UUID.randomUUID().toString()
            transfer = Transfer(id, namespace, revision, format, length, hash, file)
            call.resolve(JSObject().put("id", id))
        } finally {
            staging = false
        }
    }

    @PluginMethod
    fun appendSnapshot(call: PluginCall) = withSync(call) { _, namespace ->
        if (bridge.config.isLoggingEnabled) return@withSync call.reject("Disable Capacitor bridge logging", "SETUP_REQUIRED")
        val current = findTransfer(call, namespace) ?: return@withSync
        val encoded = call.getString("chunk")
        if (encoded.isNullOrEmpty() || encoded.length > 65536 || call.getInt("offset") != current.received) {
            return@withSync call.reject("Invalid snapshot chunk", "INVALID_BACKUP")
        }
        val bytes = Base64.decode(encoded, Base64.NO_WRAP)
        if (bytes.isEmpty() || bytes.size > current.bytes - current.received) {
            return@withSync call.reject("Snapshot exceeds declared size", "TOO_LARGE")
        }
        // Calls are serialized on the main dispatcher. The bounded write cannot overtake another chunk.
        current.file.appendBytes(bytes)
        current.received += bytes.size
        call.resolve()
    }

    @PluginMethod
    fun finishSnapshot(call: PluginCall) = withSync(call) { _, namespace ->
        val current = findTransfer(call, namespace) ?: return@withSync
        val store = prepared(namespace) ?: return@withSync call.reject("Missing prepared snapshot store", "SETUP_REQUIRED")
        transfer = null
        staging = true
        try {
            if (current.received != current.bytes) return@withSync call.reject("Incomplete snapshot", "INVALID_BACKUP")
            val staged = withContext(Dispatchers.IO) {
                val hash = current.file.inputStream().use { DropboxContentHash.of(it) }
                if (hash != current.hash) return@withContext null
                current.file.inputStream().use { store.stage(current.revision, current.format, it) }
            }
            if (staged == null) call.reject("Snapshot content hash mismatch", "INVALID_BACKUP")
            else call.resolve()
        } finally {
            current.file.delete()
            staging = false
        }
    }

    @PluginMethod
    fun discardSnapshot(call: PluginCall) = withSync(call) { _, namespace ->
        val current = findTransfer(call, namespace) ?: return@withSync
        transfer = null
        current.file.delete()
        call.resolve()
    }

    override fun handleOnDestroy() {
        transfer?.file?.delete()
        transfer = null
        scope.cancel()
        super.handleOnDestroy()
    }

    private fun withSync(call: PluginCall, action: suspend (DropboxSync<*>, String) -> Unit) {
        val namespace = call.getString("namespace")
        val host = context.applicationContext as? DropboxSyncHost
        val sync = namespace?.let { host?.dropboxSync(it) }
        if (namespace == null || sync == null) {
            call.reject("Register a DropboxSyncHost in Application.onCreate", "SETUP_REQUIRED")
            return
        }
        scope.launch {
            try {
                action(sync, namespace)
            } catch (error: CancellationException) {
                throw error
            } catch (error: SyncException) {
                call.reject("Dropbox operation failed", error.error.name)
            } catch (_: Exception) {
                call.reject("Dropbox operation failed", "UNEXPECTED")
            }
        }
    }

    private fun prepared(namespace: String): PreparedSnapshotStore? =
        (context.applicationContext as? DropboxSyncHost)?.preparedDropboxSnapshots(namespace)

    private fun findTransfer(call: PluginCall, namespace: String): Transfer? {
        val current = transfer
        if (current != null && current.namespace == namespace && current.id == call.getString("id")) return current
        call.reject("Unknown snapshot transfer", "INVALID_BACKUP")
        return null
    }

    private fun reject(call: PluginCall, result: SyncResult.Failure) {
        call.reject("Dropbox operation failed", result.error.name)
    }

    private fun resolvePassword(call: PluginCall, result: SyncResult<*>) {
        when (result) {
            is SyncResult.Success -> call.resolve()
            is SyncResult.Failure -> reject(call, result)
        }
    }

    private fun backupDto(file: BackupFile): JSObject = JSObject()
        .put("id", file.id).put("revision", file.revision).put("path", file.path)
        .put("size", file.size).put("contentHash", file.contentHash)
        .put("modifiedAt", Instant.ofEpochMilli(file.modifiedAtMillis).toString())
}
