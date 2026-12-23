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
import kotlinx.coroutines.Job
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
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
    fun allowsDropboxRestore(namespace: String): Boolean = false
    fun allowsDropboxPasswordReset(namespace: String): Boolean = false
}

@CapacitorPlugin(name = "NgArDropboxSync")
class NgArDropboxSyncPlugin : Plugin() {
    private data class Transfer(
        val id: String, val namespace: String, val revision: String, val format: String,
        val bytes: Int, val hash: String, val file: File, var received: Int = 0,
    )

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val authorizationLock = Mutex()
    private val reviews = NativeReviews()
    private data class ReviewRequest(val namespace: String, val session: String, val id: String)
    private val reviewJobs = mutableMapOf<ReviewRequest, Job>()
    private val progressJobs = mutableMapOf<String, Job>()
    private val stateJobs = mutableMapOf<String, Job>()
    private val observed = mutableMapOf<String, DropboxSync<*>>()
    private data class VerifiedSession(val id: String, val generation: String)
    private val sessions = mutableMapOf<String, VerifiedSession>()

    private fun isVerified(sync: DropboxSync<*>, namespace: String, id: String?): Boolean {
        val session = sessions[namespace] ?: return false
        return id == session.id && sync.connectionGeneration.value == session.generation &&
            sync.state.value.connection.status == ConnectionStatus.VERIFIED
    }
    private var authorizing: String? = null
    private var transfer: Transfer? = null
    private var staging = false

    @PluginMethod
    fun bridgePrivacy(call: PluginCall) {
        call.resolve(JSObject().put("private", !bridge.config.isLoggingEnabled))
    }

    @PluginMethod
    fun connect(call: PluginCall) = withSync(call) { sync, namespace ->
        val current = activity ?: return@withSync call.reject("Android Activity unavailable", "SETUP_REQUIRED")
        authorizationLock.withLock {
            sessions.remove(namespace)
            reviews.invalidate(namespace, sync)
            authorizing = namespace
            when (val result = sync.connect(current)) {
                is SyncResult.Success -> {
                    if (sync.state.value.connection.status != ConnectionStatus.AUTHORIZING) authorizing = null
                    call.resolve()
                }
                is SyncResult.Failure -> {
                    authorizing = null
                    reject(call, result)
                }
            }
        }
    }

    override fun handleOnResume() {
        super.handleOnResume()
        scope.launch {
            authorizationLock.withLock {
                val namespace = authorizing ?: return@withLock
                val sync = observed[namespace] ?: return@withLock
                authorizing = null
                val event = JSObject().put("namespace", namespace)
                val result = sync.finishAuthorization()
                if (result is SyncResult.Failure) event.put("code", result.error.name)
                notifyListeners("authorization", event)
            }
        }
    }

    @PluginMethod
    fun state(call: PluginCall) = withSync(call) { sync, namespace ->
      authorizationLock.withLock {
        // The facade persists a pending marker. It can report lost SDK state after process recreation.
        if (namespace == authorizing) {
            call.resolve(JSObject().put("account", JSONObject.NULL).put("backups", JSArray())
                .put("lastVerified", JSONObject.NULL))
            return@withLock
        }
        if (!isVerified(sync, namespace, sessions[namespace]?.id)) {
            val finished = sync.finishAuthorization()
            if (finished is SyncResult.Failure) return@withSync reject(call, finished)
            val refreshed = sync.refreshConnection()
            if (refreshed is SyncResult.Failure) return@withSync reject(call, refreshed)
        }
        if (sync.state.value.connection.status == ConnectionStatus.VERIFIED) {
            val generation = sync.connectionGeneration.value
            if (generation != null && sessions[namespace]?.generation != generation) {
                reviews.invalidate(namespace, sync)
                sessions[namespace] = VerifiedSession(UUID.randomUUID().toString(), generation)
            }
            if (!sync.passwordResetPending.value) {
                val listed = sync.listBackups()
                if (listed is SyncResult.Failure) return@withSync reject(call, listed)
            }
        }
        call.resolve(stateDto(sync, namespace, sessions[namespace]?.id))
      }
    }

    @PluginMethod
    fun cachedState(call: PluginCall) = withSync(call) { sync, namespace ->
        val id = call.getString("sessionId")
        if (!isVerified(sync, namespace, id)) {
            return@withSync call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
        }
        call.resolve(stateDto(sync, namespace, id))
    }

    private suspend fun stateDto(sync: DropboxSync<*>, namespace: String, id: String?): JSObject {
        val upload = try {
            if (id != null) prepared(namespace)?.uploadStatus() else null
        } catch (error: CancellationException) {
            throw error
        } catch (_: SyncException) {
            // The optional prepared store can be unavailable while facade recovery remains readable.
            null
        }
        val state = sync.state.value
        val verified = isVerified(sync, namespace, id)
        val account = if (verified) {
            JSObject().put("id", id)
                .put("name", state.connection.accountName ?: "")
        } else JSONObject.NULL
        val schedule = state.schedule
        val resetPending = verified && sync.passwordResetPending.value
        return JSObject().put("account", account)
            .put("backups", JSArray(if (verified) state.backups.map(::backupJson) else emptyList<JSObject>()))
            .put("historyStale", !verified || state.backupListStale || resetPending)
            .put("lastVerified", if (verified) state.lastSuccessAt?.let { Instant.ofEpochMilli(it).toString() }
                ?: JSONObject.NULL else JSONObject.NULL)
            .put("lastAttempted", if (verified) state.lastAttemptAt?.let { Instant.ofEpochMilli(it).toString() }
                ?: JSONObject.NULL else JSONObject.NULL)
            .put("lastRestored", if (verified) state.lastRestoredAt?.let { Instant.ofEpochMilli(it).toString() }
                ?: JSONObject.NULL else JSONObject.NULL)
            .put("schedule", JSObject().put("frequency", schedule.frequency.name.lowercase(Locale.ROOT))
                .put("time", schedule.time.toString()).put("weekday", schedule.weekday.value)
                .put("network", schedule.network.name.lowercase(Locale.ROOT)))
            .put("pendingChanges", verified && (state.localDirty || upload?.pendingChanges == true))
            .put("passwordResetPending", resetPending)
            .put("restoreEnabled", (context.applicationContext as DropboxSyncHost).allowsDropboxRestore(namespace))
            .put("passwordResetEnabled", (context.applicationContext as DropboxSyncHost).allowsDropboxPasswordReset(namespace))
            .put("uploadStatus", upload?.takeIf { verified }?.let {
                JSObject().put("stale", it.source.isStale).put("pendingChanges", it.pendingChanges)
                    .put("sourceRevision", it.source.latestSourceRevision ?: JSONObject.NULL)
                    .put("stagedRevision", it.source.staged?.sourceRevision ?: JSONObject.NULL)
                    .put("lastUploadedRevision", it.lastUploadedRevision ?: JSONObject.NULL)
            } ?: JSONObject.NULL)
            .put("passwordStatus", if (verified) state.password.name else JSONObject.NULL)
    }

    @PluginMethod
    fun disconnect(call: PluginCall) = withSync(call) { sync, namespace ->
        authorizationLock.withLock {
            val id = call.getString("sessionId")
            if ((id != null || sessions.containsKey(namespace)) && !isVerified(sync, namespace, id)) {
                return@withLock call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
            }
            sessions.remove(namespace)
            reviews.invalidate(namespace, sync)
            when (val result = sync.disconnect()) {
                is SyncResult.Success -> call.resolve()
                is SyncResult.Failure -> reject(call, result)
            }
        }
    }

    @PluginMethod
    fun backup(call: PluginCall) = withVerifiedSession(call) { sync ->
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
    fun command(call: PluginCall) = withSync(call) { sync, namespace ->
        val session = call.getString("sessionId")
        val action = call.getString("action")
        val request = if (session != null && action in setOf("preview", "unlockHead", "discoverOffer")) {
            call.getString("reviewId")?.let { ReviewRequest(namespace, session, it) }
        } else null
        if (request != null) {
            if (reviewJobs.containsKey(request)) return@withSync call.reject("Review already active", "BUSY")
            reviewJobs[request] = currentCoroutineContext().job
        }
        try {
            authorizationLock.withLock {
                if (!isVerified(sync, namespace, session)) {
                    return@withLock call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
                }
                val host = context.applicationContext as DropboxSyncHost
                reviews.execute(call, sync, namespace, host, !bridge.config.isLoggingEnabled)
            }
        } catch (error: CancellationException) {
            if (request != null) call.reject("Review cancelled", "CANCELLED")
            throw error
        } finally {
            if (request != null) reviewJobs.remove(request)
        }
    }

    @PluginMethod
    fun cancelReview(call: PluginCall) {
        val namespace = call.getString("namespace")
        val session = call.getString("sessionId")
        val reviewId = call.getString("reviewId")
        if (namespace == null || session == null || reviewId == null) {
            call.reject("Missing review identity", "INVALID_SELECTION")
            return
        }
        scope.launch {
            reviewJobs[ReviewRequest(namespace, session, reviewId)]?.cancel()
            call.resolve()
        }
    }

    @PluginMethod
    fun schedule(call: PluginCall) = withVerifiedSession(call, allowDisconnected = true) { sync ->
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
    fun password(call: PluginCall) = withVerifiedSession(call) { sync ->
        if (bridge.config.isLoggingEnabled) return@withVerifiedSession call.reject("Disable Capacitor bridge logging", "SETUP_REQUIRED")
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
    fun beginSnapshot(call: PluginCall) = withSync(call) { sync, namespace ->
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
            when (val limits = sync.backupPreferences()) {
                is SyncResult.Failure -> return@withSync reject(call, limits)
                is SyncResult.Success -> if (configDecodedLimit(sync, limits.value.maxBackupBytes)?.let { length > it } == true) {
                    return@withSync call.reject("Snapshot exceeds native backup limit", "TOO_LARGE")
                }
            }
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

    private fun withVerifiedSession(call: PluginCall, allowDisconnected: Boolean = false, action: suspend (DropboxSync<*>) -> Unit) =
        withSync(call) { sync, namespace ->
            authorizationLock.withLock {
                val id = call.getString("sessionId")
                val disconnected = allowDisconnected && id == null &&
                    sync.state.value.connection.status != ConnectionStatus.VERIFIED
                if (!disconnected && !isVerified(sync, namespace, id)) {
                    return@withLock call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
                }
                action(sync)
            }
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
                val requested = call.getObject("configuration")
                val config = sync.config
                if (requested == null || namespace != config.storageNamespace ||
                    requested.optString("appKey") != config.appKey ||
                    requested.optBoolean("enabled", false) != config.enabled ||
                    requested.optString("directory") != config.dropboxDirectory ||
                    requested.optString("prefix") != config.backupFilePrefix ||
                    requested.optString("extension") != config.backupFileExtension ||
                    requested.optBoolean("passwordProtection") != config.passwordProtectionEnabled ||
                    requested.optBoolean("compressionEnabled") != config.compressionEnabled ||
                    (if (requested.isNull("maxDecodedBackupBytes")) null else requested.optLong("maxDecodedBackupBytes", -1L))
                        != config.maxDecodedBackupBytes ||
                    (if (requested.isNull("retentionCount")) null else requested.optInt("retentionCount", Int.MIN_VALUE))
                        != config.retentionCount ||
                    requested.optString("retentionScope") != config.retentionScope.name ||
                    (if (requested.isNull("maximumBytes")) null else requested.optLong("maximumBytes", -1L)) != config.maxBackupBytes
                ) {
                    call.reject("Angular configuration does not match the native Dropbox configuration", "SETUP_REQUIRED")
                    return@launch
                }
                observed[namespace] = sync
                stateJobs.getOrPut(namespace) {
                    scope.launch {
                        var lastEvent: Pair<String, String>? = null
                        combine(sync.state, sync.passwordResetPending, sync.connectionGeneration) { _, _, _ -> Unit }.collect {
                            val id = sessions[namespace]?.id ?: return@collect
                            val state = stateDto(sync, namespace, id)
                            if (sessions[namespace]?.id != id) return@collect
                            if (state.isNull("account")) {
                                sessions.remove(namespace)
                                reviews.invalidate(namespace, sync)
                            }
                            val event = id to state.toString()
                            if (event == lastEvent) return@collect
                            lastEvent = event
                            notifyListeners("syncState", JSObject().put("namespace", namespace)
                                .put("sessionId", id).put("state", state))
                        }
                    }
                }
                progressJobs.getOrPut(namespace) {
                    scope.launch {
                        sync.transferProgress.collect { progress ->
                            val id = sessions[namespace]?.id ?: return@collect
                            notifyListeners("transferProgress", JSObject().put("namespace", namespace)
                                .put("sessionId", id)
                                .put("progress", progress?.let {
                                    JSObject().put("stage", it.stage.name).put("bytes", it.bytesTransferred)
                                        .put("total", it.totalBytes)
                                } ?: JSONObject.NULL))
                        }
                    }
                }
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

    private fun configDecodedLimit(sync: DropboxSync<*>, storedLimit: Long?): Long? =
        sync.config.maxDecodedBackupBytes ?: storedLimit.takeUnless { sync.config.compressionEnabled }

    private fun prepared(namespace: String): PreparedSnapshotStore? =
        (context.applicationContext as? DropboxSyncHost)?.preparedDropboxSnapshots(namespace)

    private fun findTransfer(call: PluginCall, namespace: String): Transfer? {
        val current = transfer
        if (current != null && current.namespace == namespace && current.id == call.getString("id")) return current
        call.reject("Unknown snapshot transfer", "INVALID_BACKUP")
        return null
    }

    private fun reject(call: PluginCall, result: SyncResult.Failure) {
        call.reject("Dropbox operation failed", result.error.name,
            JSObject().put("retryAfterMillis", result.retryAfterMillis ?: JSONObject.NULL))
    }

    private fun resolvePassword(call: PluginCall, result: SyncResult<*>) {
        when (result) {
            is SyncResult.Success -> call.resolve()
            is SyncResult.Failure -> reject(call, result)
        }
    }

}
