package io.github.actionanand.ngar.dropboxsync

import android.Manifest
import android.app.NotificationManager
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.util.Base64
import androidx.core.app.NotificationManagerCompat
import com.actionanand.ar.dropboxsync.BackupOperationOptions
import com.actionanand.ar.dropboxsync.BackupAuthorization
import com.actionanand.ar.dropboxsync.BiometricResetPolicy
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
import com.getcapacitor.PermissionState
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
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

/** Opt in using the application dataset coordinator and its existing biometric preference. */
interface DropboxBiometricResetHost : DropboxSyncHost {
    fun dropboxBackupAuthorization(namespace: String): BackupAuthorization?
    fun dropboxBiometricResetPolicy(namespace: String): BiometricResetPolicy?
}

@CapacitorPlugin(name = "NgArDropboxSync", permissions = [
    Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])
])
class NgArDropboxSyncPlugin : Plugin() {
    private data class Transfer(
        val id: String, val namespace: String, val revision: String, val format: String,
        val bytes: Int, val hash: String, val file: File, var received: Int = 0,
    )

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val authorizationLock = Mutex()
    private val reviews = NativeReviews()
    private val presentationJobs = mutableMapOf<String, Job>()
    private var notificationRequestPending = false
    private val progressJobs = mutableMapOf<String, Job>()
    private val operationJobs = mutableMapOf<String, Job>()
    private val stateJobs = mutableMapOf<String, Job>()
    private val observed = mutableMapOf<String, DropboxSync<*>>()
    private data class VerifiedSession(val id: String, val generation: String)
    private val sessions = mutableMapOf<String, VerifiedSession>()
    private val loadedHistory = mutableMapOf<String, String>()
    // Explicit and observer reads share the same attempt window. Only a verified success marks history loaded.
    private class HistoryAttempt(val sessionId: String, var completed: Boolean = false)
    private val attemptedHistory = mutableMapOf<String, HistoryAttempt>()

    private fun canLoadHistory(sync: DropboxSync<*>, namespace: String, id: String?) =
        isVerified(sync, namespace, id) && !sync.passwordResetPending.value && sync.networkEligible.value &&
            sync.operationState.value?.let { it.active || it.canCancel } != true

    private suspend fun loadHistory(sync: DropboxSync<*>, namespace: String, id: String): SyncResult<List<BackupFile>> {
        val attempt = HistoryAttempt(id)
        attemptedHistory[namespace] = attempt
        try {
            return sync.listBackups().also { result ->
                if (result is SyncResult.Success && isVerified(sync, namespace, id)) loadedHistory[namespace] = id
            }
        } finally {
            attempt.completed = true
        }
    }

    private fun isVerified(sync: DropboxSync<*>, namespace: String, id: String?): Boolean {
        val session = sessions[namespace] ?: return false
        return namespace != authorizing && id == session.id && sync.connectionGeneration.value == session.generation &&
            sync.operationOptions.isAuthorized() &&
            sync.state.value.connection.status == ConnectionStatus.VERIFIED
    }

    private fun bindVerifiedSession(sync: DropboxSync<*>, namespace: String): String? {
        if (namespace == authorizing) return null
        val generation = sync.connectionGeneration.value ?: return null
        if (sync.state.value.connection.status != ConnectionStatus.VERIFIED || !sync.operationOptions.isAuthorized()) return null
        val previous = sessions[namespace]
        if (previous?.generation == generation) return previous.id
        return UUID.randomUUID().toString().also { sessions[namespace] = VerifiedSession(it, generation) }
    }
    private var authorizing: String? = null
    private var transfer: Transfer? = null
    private var staging = false

    @PluginMethod
    fun bridgePrivacy(call: PluginCall) {
        call.resolve(JSObject().put("private", !bridge.config.isLoggingEnabled))
    }

    @PluginMethod
    fun restorePolicy(call: PluginCall) = withSync(call) { sync, _ ->
        call.resolve(JSObject().put("requireEncryptedRestore", sync.config.requireEncryptedRestore))
    }

    @PluginMethod
    fun connect(call: PluginCall) = withSync(call) { sync, namespace ->
        val current = activity ?: return@withSync call.reject("Android Activity unavailable", "SETUP_REQUIRED")
        authorizationLock.withLock {
            authorizing = namespace
            sessions.remove(namespace)
            reviews.invalidate(namespace, sync)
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
                val event = JSObject().put("namespace", namespace)
                val result = sync.finishAuthorization()
                authorizing = null
                if (result is SyncResult.Failure) event.put("code", result.error.name)
                else bindVerifiedSession(sync, namespace)?.let { event.put("sessionId", it) }
                notifyListeners("authorization", event)
            }
        }
    }

    @PluginMethod
    fun state(call: PluginCall) = withSync(call) { sync, namespace ->
      val sessionAtRequest = sessions[namespace]?.id
      val attemptAtRequest = attemptedHistory[namespace]
      val refreshKnownHistory = sessionAtRequest != null &&
          if (attemptAtRequest == null) loadedHistory[namespace] == sessionAtRequest
          else attemptAtRequest.sessionId == sessionAtRequest && attemptAtRequest.completed
      // A fresh view must be able to attach while a caller is still awaiting its typed result.
      if (sync.operationState.value?.let { it.active || it.canCancel } == true) {
          call.resolve(stateDto(sync, namespace, bindVerifiedSession(sync, namespace)))
          return@withSync
      }
      authorizationLock.withLock {
        // The facade persists a pending marker. It can report lost SDK state after process recreation.
        if (namespace == authorizing) {
            call.resolve(JSObject().put("account", JSONObject.NULL).put("backups", JSArray())
                .put("lastVerified", JSONObject.NULL))
            return@withLock
        }
        if (!isVerified(sync, namespace, sessions[namespace]?.id)) {
            val finished = sync.finishAuthorization()
            if (finished is SyncResult.Failure && sync.state.value.connection.status != ConnectionStatus.UNVERIFIED)
                return@withSync reject(call, finished)
            if (sync.state.value.connection.status != ConnectionStatus.UNVERIFIED) {
                val refreshed = sync.refreshConnection()
                if (refreshed is SyncResult.Failure && sync.state.value.connection.status != ConnectionStatus.UNVERIFIED)
                    return@withSync reject(call, refreshed)
            }
        }
        val id = bindVerifiedSession(sync, namespace)
        if (id != null && canLoadHistory(sync, namespace, id)) {
            // Coalesce a first read with an observer that started it while this call waited for the lock.
            val attempt = attemptedHistory[namespace]
            if ((refreshKnownHistory && sessionAtRequest == id && attempt == attemptAtRequest) ||
                (loadedHistory[namespace] != id && attempt?.sessionId != id)) {
                val listed = loadHistory(sync, namespace, id)
                if (listed is SyncResult.Failure && listed.error.name != "RATE_LIMITED") return@withSync reject(call, listed)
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

    @PluginMethod
    fun operationAction(call: PluginCall) = withSync(call) { sync, namespace ->
        val session = call.getString("sessionId")
        if (!isVerified(sync, namespace, session)) {
            return@withSync call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
        }
        val id = call.getString("operationId") ?: return@withSync call.reject("Operation required", "INVALID_SELECTION")
        when (call.getString("action")) {
            "consumeRestore" -> {
                val report = sync.consumeOperationRestoreReport(id)
                if (report == null) call.resolve() else call.resolve(restoreReportJson(report))
            }
            "cancel", "minimize" -> {
                val operation = sync.operationState.value
                val accepted = if (operation?.id != id) false else if (call.getString("action") == "cancel") {
                    operation.canCancel && sync.cancelOperation(id)
                } else {
                    val minimized = call.getBoolean("minimized") == true
                    sync.setOperationMinimized(id, minimized).also {
                        if (it && minimized) OperationPresentation.rememberMinimized(sync, id)
                    }
                }
                call.resolve(JSObject().put("accepted", accepted))
            }
            else -> call.reject("Unknown operation action", "INVALID_SELECTION")
        }
    }

    private fun notificationStatus(sync: DropboxSync<*>): JSObject {
        val options = sync.operationOptions
        val channel = context.getSystemService(NotificationManager::class.java)
            .getNotificationChannel(BackupOperationOptions.NOTIFICATION_CHANNEL_ID)
        val permission = if (Build.VERSION.SDK_INT >= 33) getPermissionState("notifications") else PermissionState.GRANTED
        return JSObject().put("managed", options.manageNotificationPermission)
            .put("granted", permission == PermissionState.GRANTED)
            .put("canRequest", Build.VERSION.SDK_INT >= 33 && permission in setOf(PermissionState.PROMPT, PermissionState.PROMPT_WITH_RATIONALE))
            .put("available", permission == PermissionState.GRANTED && NotificationManagerCompat.from(context).areNotificationsEnabled() &&
                (channel == null || channel.importance != NotificationManager.IMPORTANCE_NONE))
            .put("title", options.notificationPermissionTitle ?: JSONObject.NULL)
            .put("description", options.notificationPermissionDescription ?: JSONObject.NULL)
    }

    @PluginMethod
    fun notifications(call: PluginCall) = withSync(call) { sync, _ ->
        if (call.getString("action", "status") == "status") {
            return@withSync call.resolve(notificationStatus(sync))
        }
        if (!sync.operationOptions.manageNotificationPermission || !sync.operationOptions.isAuthorized()) {
            return@withSync call.reject("Notification settings are managed by the host", "PERMISSION")
        }
        val status = notificationStatus(sync)
        when (call.getString("action")) {
            "request" -> {
                if (!status.optBoolean("canRequest") || notificationRequestPending) return@withSync call.resolve(status)
                if (activity == null) return@withSync call.resolve(status)
                notificationRequestPending = true
                requestPermissionForAlias("notifications", call, "notificationPermissionResult")
            }
            "settings" -> {
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                activity?.startActivity(intent)
                call.resolve(status)
            }
            else -> call.reject("Unknown notification action", "INVALID_SELECTION")
        }
    }

    @PermissionCallback
    private fun notificationPermissionResult(call: PluginCall) {
        notificationRequestPending = false
        val sync = call.getString("namespace")?.let { observed[it] }
        if (sync == null) call.reject("Dropbox namespace unavailable", "SETUP_REQUIRED")
        else call.resolve(notificationStatus(sync))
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
        val historyReady = verified && loadedHistory[namespace] == id && !state.backupListStale && !resetPending
        return JSObject().put("account", account)
            .put("connectionStatus", state.connection.status.name)
            .put("networkEligible", sync.networkEligible.value)
            .put("operation", if (verified) operationJson(sync) else JSONObject.NULL)
            .put("restoreOperationIds", JSArray(if (verified) sync.unconsumedRestoreOperationIds.value else emptyList<String>()))
            .put("backups", JSArray(if (historyReady) state.backups.map(::backupJson) else emptyList<JSObject>()))
            .put("historyStale", !historyReady)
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
            val unverified = id == null && sync.state.value.connection.status == ConnectionStatus.UNVERIFIED
            if (!sync.operationOptions.isAuthorized() || (!unverified && !isVerified(sync, namespace, id))) {
                return@withLock call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
            }
            if (sync.operationState.value?.active == true) return@withLock call.reject("Dropbox operation in progress", "BUSY")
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
        val result = sync.startSync(call.getBoolean("force", false) == true).awaitOperation()
        when (result) {
            is SyncResult.Success -> call.resolve(JSObject()
                .put("decision", result.value.check.decision.name)
                .put("uploaded", result.value.uploaded?.let(::backupJson) ?: JSONObject.NULL)
                .put("cleanupWarning", result.value.cleanupWarning?.name ?: JSONObject.NULL))
            is SyncResult.Failure -> reject(call, result)
        }
    }

    @PluginMethod
    fun command(call: PluginCall) = withSync(call) { sync, namespace ->
        val session = call.getString("sessionId")
        val host = context.applicationContext as DropboxSyncHost
        if (call.getString("action") in setOf("biometricResetAvailability", "stopBiometricResetAvailability", "authenticateReset", "releaseResetBiometric")) {
            if (!isVerified(sync, namespace, session)) return@withSync call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
            return@withSync reviews.biometric(call, sync, namespace, host, activity, !bridge.config.isLoggingEnabled, scope,
                current = { isVerified(sync, namespace, session) }, publish = { observationId, status ->
                    notifyListeners("dropboxBiometricAvailability", JSObject().put("namespace", namespace)
                        .put("sessionId", session).put("observationId", observationId).put("status", status))
                }, publishRetired = { id ->
                    notifyListeners("dropboxBiometricProofRetired", JSObject().put("namespace", namespace)
                        .put("sessionId", session).put("ticket", call.getString("ticket"))
                        .put("requestId", call.getString("requestId")).put("id", id))
                })
        }
        authorizationLock.withLock {
            if (!isVerified(sync, namespace, call.getString("sessionId"))) {
                return@withLock call.reject("Verify the current Dropbox session again", "SESSION_CHANGED")
            }
            reviews.execute(call, sync, namespace, host, !bridge.config.isLoggingEnabled, activity)
        }
    }

    @PluginMethod
    fun schedule(call: PluginCall) = withVerifiedSession(call, allowDisconnected = true) { sync ->
        if (sync.operationState.value?.active == true) return@withVerifiedSession call.reject("Dropbox operation in progress", "BUSY")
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
                "create" -> resolvePassword(call, sync.startPasswordSetup(password, confirmation).awaitOperation())
                "unlock" -> resolvePassword(call, sync.startPasswordUnlock(password).awaitOperation())
                "rotate" -> resolvePassword(call, sync.startPasswordRotation(password, next, confirmation).awaitOperation())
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

    override fun handleOnStop() {
        reviews.background()
        super.handleOnStop()
    }

    override fun handleOnDestroy() {
        reviews.close()
        transfer?.file?.delete()
        transfer = null
        scope.cancel()
        val registered = observed.toMap()
        val pendingReviews = reviews
        CoroutineScope(Dispatchers.Main.immediate).launch {
            registered.forEach { (namespace, sync) -> pendingReviews.invalidate(namespace, sync) }
        }
        super.handleOnDestroy()
    }

    private fun withVerifiedSession(call: PluginCall, allowDisconnected: Boolean = false, action: suspend (DropboxSync<*>) -> Unit) =
        withSync(call) { sync, namespace ->
            authorizationLock.withLock {
                val id = call.getString("sessionId")
                val disconnected = allowDisconnected && id == null && sync.operationOptions.isAuthorized() &&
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
                    (requested.opt("requireEncryptedRestore") ?: false) != config.requireEncryptedRestore ||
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
                        val engineOwned = sync.operationState.map { it?.let { operation -> operation.active || operation.canCancel } == true }
                            .distinctUntilChanged()
                        combine(sync.state, sync.passwordResetPending, sync.connectionGeneration, sync.networkEligible,
                            engineOwned) { _, resetPending, _, networkEligible, owned ->
                            networkEligible && !owned && !resetPending
                        }.collect { eligible ->
                            // Only a real eligibility transition re-arms a failed initial listing. The listing's
                            // own state emissions are not a trigger, and Maven remains responsible for provider backoff.
                            if (!eligible) attemptedHistory.remove(namespace)
                            val previous = sessions[namespace]?.id
                            val verified = bindVerifiedSession(sync, namespace)
                            if (previous != null && verified != null && verified != previous) {
                                notifyListeners("authorization", JSObject().put("namespace", namespace).put("sessionId", verified))
                            }
                            val id = sessions[namespace]?.id
                            val state = stateDto(sync, namespace, id)
                            if (sessions[namespace]?.id != id) return@collect
                            if (id != null && state.isNull("account")) {
                                sessions.remove(namespace)
                                reviews.invalidate(namespace, sync)
                            }
                            val event = (id ?: "") to state.toString()
                            if (event != lastEvent) {
                                lastEvent = event
                                notifyListeners("syncState", JSObject().put("namespace", namespace)
                                    .put("sessionId", id ?: JSONObject.NULL).put("state", state))
                            }
                            if (eligible && verified != null && attemptedHistory[namespace]?.sessionId != verified && loadedHistory[namespace] != verified &&
                                canLoadHistory(sync, namespace, verified)) {
                                authorizationLock.withLock {
                                    if (attemptedHistory[namespace]?.sessionId != verified && loadedHistory[namespace] != verified &&
                                        canLoadHistory(sync, namespace, verified)) {
                                        loadHistory(sync, namespace, verified)
                                    }
                                }
                                // A successful empty listing may not emit a new Maven StateFlow value.
                                val refreshed = stateDto(sync, namespace, verified)
                                if (isVerified(sync, namespace, verified) && refreshed.toString() != state.toString()) {
                                    lastEvent = verified to refreshed.toString()
                                    notifyListeners("syncState", JSObject().put("namespace", namespace)
                                        .put("sessionId", verified).put("state", refreshed))
                                }
                            }
                        }
                    }
                }
                operationJobs.getOrPut(namespace) {
                    scope.launch {
                        combine(sync.operationState, sync.unconsumedRestoreOperationIds, sync.connectionGeneration) { operation, ids, _ ->
                            operation to ids
                        }.collect { (operation, ids) ->
                            presentationJobs.remove(namespace)?.cancel()
                            val id = sessions[namespace]?.id
                            if (!isVerified(sync, namespace, id)) return@collect
                            notifyListeners("operationState", JSObject().put("namespace", namespace)
                                .put("sessionId", id).put("operation", operationJson(sync))
                                .put("restoreOperationIds", JSArray(ids)))
                            val wait = operation?.takeIf { it.active && it.background && !it.minimized &&
                                !OperationPresentation.hasMinimized(sync, it.id) }
                                ?.let { sync.remainingForegroundWaitMillis(it.id) }
                            if (operation != null && wait != null) {
                                presentationJobs[namespace] = scope.launch {
                                    delay(wait)
                                    if (isVerified(sync, namespace, id) && sync.setOperationMinimized(operation.id, true)) {
                                        OperationPresentation.rememberMinimized(sync, operation.id)
                                    }
                                }
                            }
                        }
                    }
                }
                progressJobs.getOrPut(namespace) {
                    scope.launch {
                        sync.transferProgress.collect { progress ->
                            val id = sessions[namespace]?.id ?: return@collect
                            if (!isVerified(sync, namespace, id)) return@collect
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
            } catch (_: NativeOperationCancelled) {
                call.reject("Dropbox operation interrupted", "CANCELLED")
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
