package io.github.actionanand.ngar.dropboxsync

import android.app.Activity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

import com.actionanand.ar.dropboxsync.*
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

/** Upstream review objects remain in the Activity-scoped plugin. */
internal class NativeReviews {
    private data class Review<T>(val id: String, val value: T, val authorization: BackupAuthorization? = null)
    private data class Prompt(val request: String, val job: Job)
    private data class Proof(val id: String, val request: String, val review: Review<PasswordResetReview>,
        val grant: BiometricResetAuthorization, val expiry: Job, val publishRetired: (String) -> Unit)
    private data class Observer(val ticket: String, val id: String?, val job: Job)
    private val conflicts = mutableMapOf<String, Review<ConflictTicket>>()
    private val restores = mutableMapOf<String, Review<RestoreTicket>>()
    private val resets = mutableMapOf<String, Review<PasswordResetReview>>()
    private val prompts = mutableMapOf<String, Prompt>()
    private val proofs = mutableMapOf<String, Proof>()
    private val observers = mutableMapOf<String, Observer>()

    suspend fun invalidate(namespace: String, sync: DropboxSync<*>) {
        conflicts.remove(namespace)
        retireBiometrics(namespace)
        resets.remove(namespace)
        restores.remove(namespace)?.let { sync.dismissRestore(it.value) }
    }

    suspend fun execute(call: PluginCall, sync: DropboxSync<*>, namespace: String,
        host: DropboxSyncHost, privateBridge: Boolean, activity: Activity?) {
        val action = call.getString("action")
        when (action) {
            "check" -> result(call, sync.checkForChanges()) { check ->
                val reviewed = check.conflict?.let { Review(UUID.randomUUID().toString(), it) }
                if (reviewed == null) conflicts.remove(namespace) else conflicts[namespace] = reviewed
                JSObject().put("decision", check.decision.name).put("remote", check.remote?.let(::backupJson) ?: JSONObject.NULL)
                    .put("ticket", reviewed?.id ?: JSONObject.NULL)
                    .put("details", check.conflictDetails?.let(::previewJson) ?: JSONObject.NULL)
            }
            "keepLocal" -> {
                val ticket = consume(call, namespace, conflicts) ?: return
                if (call.getBoolean("consent") != true) return invalid(call)
                result(call, sync.startKeepLocal(ticket).awaitOperation(), ::outcome)
            }
            "discoverOffer" -> {
                if (!host.allowsDropboxRestore(namespace) || sync.passwordResetPending.value ||
                    sync.state.value.password in setOf(PasswordStatus.ROTATION_PENDING, PasswordStatus.ENCRYPTION_PENDING)) {
                    call.resolve()
                    return
                }
                when (val check = sync.startDiscovery().awaitOperation()) {
                    is SyncResult.Success -> {
                        val file = check.value.remote
                        if (file != null && check.value.decision in setOf(SyncDecision.RESTORE_AVAILABLE, SyncDecision.CONFLICT) &&
                            !sync.hasOfferedConnectionReview(file)) {
                            call.resolve(JSObject().put("kind", "review").put("file", backupJson(file)))
                        } else call.resolve()
                    }
                    is SyncResult.Failure -> {
                        if (check.error !in setOf(SyncError.PASSWORD_REQUIRED, SyncError.INCORRECT_PASSWORD_OR_TAMPERED)) {
                            return reject(call, check)
                        }
                        val file = sync.backupRequiringPassword.value
                        if (file != null && sync.config.passwordProtectionEnabled &&
                            !sync.hasOfferedConnectionUnlock(file)) {
                            call.resolve(JSObject().put("kind", "unlock").put("file", backupJson(file)))
                        } else call.resolve()
                    }
                }
            }
            "dismissOffer" -> {
                if (!host.allowsDropboxRestore(namespace)) return unavailable(call)
                val kind = call.getString("kind")
                val file = when (kind) {
                    "review" -> sync.state.value.change?.remote
                    "unlock" -> sync.backupRequiringPassword.value
                    else -> return invalid(call)
                }
                if (file != null && file.id == call.getString("fileId") && file.revision == call.getString("revision") &&
                    file.contentHash == call.getString("contentHash")) {
                    if (kind == "unlock") sync.claimConnectionUnlock(file) else sync.claimConnectionReview(file)
                }
                call.resolve()
            }
            "preview", "autoOffer", "unlockHead" -> {
                if (action != "unlockHead" && !host.allowsDropboxRestore(namespace)) return unavailable(call)
                val id = call.getString("fileId")
                val revision = call.getString("revision")
                val files = sync.listBackups()
                if (files is SyncResult.Failure) return reject(call, files)
                val hash = call.getString("contentHash")
                val file = (files as SyncResult.Success).value.firstOrNull {
                    it.id == id && it.revision == revision && (hash == null || it.contentHash == hash)
                }
                    ?: return invalid(call)
                if (action == "autoOffer") {
                    call.resolve(JSObject().put("offered", sync.claimAutomaticRestoreOffer(file)))
                    return
                }
                if (call.data.has("password") && !privateBridge) return unavailable(call)
                val password = call.getString("password")?.toCharArray()
                try {
                    if (action == "unlockHead") {
                        if (password == null || hash == null) return invalid(call)
                        result(call, sync.startPasswordUnlock(password, file).awaitOperation()) { JSObject() }
                        return
                    }
                    restores.remove(namespace)?.let { sync.dismissRestore(it.value) }
                    val current = call.getBoolean("current") == true
                    val preview = if (password == null) sync.startRestorePreview(file, current)
                        else sync.startRestorePreview(file, password, current)
                    val outcome = try {
                        preview.awaitOperation()
                    } catch (cancelled: CancellationException) {
                        // A destroyed Activity cannot expose this ticket. Dispose only the ticket
                        // from this exact handle once the facade has finished preparing it.
                        if (preview is SyncResult.Success) withContext(NonCancellable) {
                            val result = try { preview.value.await() } catch (_: CancellationException) { null }
                            if (result is SyncResult.Success) sync.dismissRestore(result.value)
                        }
                        throw cancelled
                    }
                    result(call, outcome) { ticket ->
                        val review = Review(UUID.randomUUID().toString(), ticket)
                        restores[namespace] = review
                        previewJson(ticket.preview).put("ticket", review.id).put("file", backupJson(ticket.file))
                    }
                } finally { password?.fill('\u0000') }
            }
            "restore", "dismiss" -> {
                if (!host.allowsDropboxRestore(namespace)) return unavailable(call)
                val ticket = consume(call, namespace, restores) ?: return
                if (action == "dismiss") {
                    sync.dismissRestore(ticket)
                    call.resolve()
                    return
                }
                val mode = when (call.getString("mode")) {
                    "replace" -> if (ticket.preview.canReplace) RestoreMode.REPLACE else null
                    "merge" -> if (ticket.preview.canMerge) RestoreMode.MERGE else null
                    else -> null
                }
                if (call.getBoolean("consent") != true || mode == null) {
                    sync.dismissRestore(ticket)
                    return invalid(call)
                }
                if (sync.backgroundRestoreAllowed) {
                    // Resolving a bridge call does not acknowledge delivery to a surviving UI.
                    result(call, sync.startRestore(ticket, mode).awaitOperation(), ::restoreReportJson)
                } else {
                    result(call, sync.restore(ticket, mode), ::restoreReportJson)
                }
            }
            "reviewReset", "confirmReset", "resumeReset" -> {
                if (!host.allowsDropboxPasswordReset(namespace)) return unavailable(call)
                when (action) {
                    "reviewReset" -> {
                        retireBiometrics(namespace)
                        resets.remove(namespace)
                        val policyHost = host as? DropboxBiometricResetHost
                        val authorization = policyHost?.dropboxBackupAuthorization(namespace)
                        result(call, sync.reviewPasswordReset()) { reset ->
                            val review = Review(UUID.randomUUID().toString(), reset, authorization)
                            resets[namespace] = review
                            val availability = if (authorization != null && activity != null && !sync.passwordResetPending.value) {
                                sync.biometricResetAvailability(activity, policyHost.dropboxBiometricResetPolicy(namespace))
                            } else BiometricResetAvailability.HIDDEN
                            JSObject().put("ticket", review.id).put("accountName", reset.accountName)
                                .put("files", JSArray(reset.files.map(::backupJson)))
                                .put("willBackUpLocalData", reset.willBackUpLocalData)
                                .put("pending", sync.passwordResetPending.value).put("biometric", availability.name)
                        }
                    }
                    "confirmReset" -> {
                        if (call.getBoolean("consent") != true || !privateBridge) return invalid(call)
                        val proofId = call.getString("biometricProof")
                        val proof = proofId?.let {
                            proofs[namespace]?.takeIf { proof -> proof.id == it && proof.review === resets[namespace] &&
                                proof.review.id == call.getString("ticket") &&
                                proof.review.authorization === (host as? DropboxBiometricResetHost)?.dropboxBackupAuthorization(namespace) }
                                ?: return invalid(call)
                        }
                        val reset = consume(call, namespace, resets) ?: return
                        val password = call.getString("password")?.toCharArray()
                        val confirmation = call.getString("confirmation")?.toCharArray()
                        try {
                            if (proof != null) {
                                if (password == null || confirmation == null) return invalid(call)
                                result(call, sync.startPasswordResetWithBiometrics(reset, password, confirmation, true, proof.grant)
                                    .awaitOperation(), ::resetOutcome)
                                return
                            }
                            val submitted = if (password != null && confirmation != null) {
                                sync.startPasswordReset(reset, password, confirmation)
                            } else if (password == null && confirmation == null) {
                                sync.startPasswordReset(reset)
                            } else return invalid(call)
                            result(call, submitted.awaitOperation(), ::resetOutcome)
                        } finally {
                            retireBiometrics(namespace)
                            password?.fill('\u0000')
                            confirmation?.fill('\u0000')
                        }
                    }
                    else -> {
                        if (call.getBoolean("consent") != true) return invalid(call)
                        result(call, sync.startResumePasswordReset().awaitOperation(), ::resetOutcome)
                    }
                }
            }
            "validatePassword" -> {
                if (!privateBridge) return unavailable(call)
                val password = call.getString("password").orEmpty().toCharArray()
                try {
                    val policy = sync.validateNewBackupPassword(password)
                    call.resolve(JSObject().put("characterCount", policy.characterCount)
                        .put("failures", JSArray(policy.failures.map { it.name }))
                        .put("rules", JSArray(sync.passwordPolicy.configuredRules(sync.config.minimumPasswordLength).map { it.name }))
                        .put("minimumLength", sync.passwordPolicy.minimumLength ?: sync.config.minimumPasswordLength ?: JSONObject.NULL)
                        .put("maximumLength", sync.passwordPolicy.maximumLength ?: JSONObject.NULL))
                } finally { password.fill('\u0000') }
            }
            "abandonUpload" -> {
                if (call.getBoolean("consent") != true) return invalid(call)
                result(call, sync.abandonPendingUpload()) { JSObject() }
            }
            "preferences" -> result(call, sync.backupPreferences()) { preferences(sync, it) }
            "retention" -> {
                if (call.getBoolean("consent") != true || !call.data.has("count")) return invalid(call)
                if (!call.data.isNull("count") && call.getInt("count") == null) return invalid(call)
                result(call, sync.setBackupRetention(call.getInt("count"), confirmCleanup = true)) { preferences(sync, it) }
            }
            "sizeLimit" -> {
                if (!call.data.has("bytes")) return invalid(call)
                val raw = call.data.opt("bytes")
                if (!call.data.isNull("bytes") && raw !is Int && raw !is Long) return invalid(call)
                result(call, sync.setBackupSizeLimit((raw as? Number)?.toLong())) { preferences(sync, it) }
            }
            else -> invalid(call)
        }
    }

    suspend fun biometric(call: PluginCall, sync: DropboxSync<*>, namespace: String, host: DropboxSyncHost,
        activity: Activity?, privateBridge: Boolean, scope: CoroutineScope, current: () -> Boolean,
        publish: (String?, String) -> Unit, publishRetired: (String) -> Unit) {
        val action = call.getString("action")
        val request = call.getString("requestId")
        val observation = call.getString("observationId")
        if (action == "stopBiometricResetAvailability") {
            val owner = observers[namespace]
            if (owner != null && observation != null && owner.id == observation && owner.ticket == call.getString("ticket")) {
                observers.remove(namespace)?.job?.cancel()
            }
            return call.resolve()
        }
        if (action == "releaseResetBiometric") {
            if (request != null) retireBiometrics(namespace, request)
            return call.resolve()
        }
        val policyHost = host as? DropboxBiometricResetHost
        val review = resets[namespace]?.takeIf { it.id == call.getString("ticket") }
        val auth = review?.authorization
        val policy = policyHost?.dropboxBiometricResetPolicy(namespace)
        if (!privateBridge || !host.allowsDropboxPasswordReset(namespace) || activity == null || review == null ||
            auth == null || policyHost == null || policy == null || auth !== policyHost.dropboxBackupAuthorization(namespace) || sync.passwordResetPending.value) {
            if (action == "biometricResetAvailability") return call.resolve(JSObject().put("status", "HIDDEN"))
            return unavailable(call)
        }
        fun stillCurrent(): Boolean = current() && resets[namespace] === review && auth === policyHost.dropboxBackupAuthorization(namespace) &&
            host.allowsDropboxPasswordReset(namespace)
        if (action == "biometricResetAvailability") {
            observers.remove(namespace)?.job?.cancel()
            val status = sync.biometricResetAvailability(activity, policy).name
            val job = scope.launch {
                var last = status
                combine(policy.enabled, sync.state, sync.operationState, sync.passwordResetPending) { _, _, _, _ -> Unit }
                    .collect {
                        if (stillCurrent()) {
                            val updated = if (sync.passwordResetPending.value) BiometricResetAvailability.HIDDEN
                                else sync.biometricResetAvailability(activity, policy)
                            if (updated.name != last) {
                                last = updated.name
                                publish(observation, last)
                            }
                        }
                    }
            }
            observers[namespace] = Observer(review.id, observation, job)
            return call.resolve(JSObject().put("status", status))
        }
        if (request == null || prompts.containsKey(namespace)) return call.reject("Biometric verification already active", "BUSY")
        val prompt = Prompt(request, requireNotNull(currentCoroutineContext()[Job]))
        prompts[namespace] = prompt
        try {
            when (val result = sync.authenticateBiometricReset(activity, policy, auth, review.value,
                call.getString("title") ?: "Verify identity", call.getString("cancel") ?: "Cancel")) {
                is BiometricResetAuthentication.Verified -> {
                    val grant = result.authorization
                    try {
                        currentCoroutineContext().ensureActive()
                        if (!stillCurrent() || !policy.enabled.value) { grant.close(); return invalid(call) }
                        auth.requireCurrent()
                        retireProof(namespace)
                        val id = UUID.randomUUID().toString()
                        val expiry = scope.launch(start = CoroutineStart.LAZY) {
                            // Observe disablement on the emitting thread before returning to Main to retire the proof.
                            withTimeoutOrNull(60_000) { withContext(Dispatchers.Unconfined) { policy.enabled.first { !it } } }
                            if (proofs[namespace]?.id == id) retireProof(namespace)
                        }
                        proofs[namespace] = Proof(id, request, review, grant, expiry, publishRetired)
                        expiry.start()
                        call.resolve(JSObject().put("id", id))
                    } catch (error: Exception) { grant.close(); throw error }
                }
                BiometricResetAuthentication.Cancelled -> call.reject("Biometric verification cancelled", "CANCELLED")
                is BiometricResetAuthentication.Unavailable -> call.reject("Biometric verification unavailable",
                    if (result.reason == BiometricResetAvailability.BUSY) "BUSY" else "PERMISSION")
                is BiometricResetAuthentication.Failed -> call.reject("Biometric verification failed", "PERMISSION")
            }
        } catch (error: CancellationException) {
            if (scope.isActive) call.reject("Biometric verification cancelled", "CANCELLED")
            throw error
        } catch (_: BackupAuthorizationRevoked) { invalid(call) }
        finally { if (prompts[namespace] === prompt) prompts.remove(namespace) }
    }

    private fun retireBiometrics(namespace: String, request: String? = null) {
        if (request == null) observers.remove(namespace)?.job?.cancel()
        prompts[namespace]?.takeIf { request == null || it.request == request }?.let {
            prompts.remove(namespace)
            it.job.cancel()
        }
        retireProof(namespace, request)
    }

    private fun retireProof(namespace: String, request: String? = null) {
        proofs[namespace]?.takeIf { request == null || it.request == request }?.let {
            proofs.remove(namespace)
            it.expiry.cancel()
            it.grant.close()
            it.publishRetired(it.id)
        }
    }

    fun background() {
        prompts.toMap().forEach { (namespace, prompt) -> retireBiometrics(namespace, prompt.request) }
        proofs.keys.toList().forEach { retireProof(it) }
    }

    fun close() {
        (prompts.keys + proofs.keys + observers.keys).toSet().forEach { retireBiometrics(it) }
        resets.clear()
    }

    private fun <T> consume(call: PluginCall, namespace: String, reviews: MutableMap<String, Review<T>>): T? {
        val review = reviews[namespace]
        if (review != null && call.getString("ticket") == review.id) {
            reviews.remove(namespace)
            return review.value
        }
        invalid(call)
        return null
    }

    private fun invalid(call: PluginCall) { call.reject("Dropbox review is required", "INVALID_SELECTION") }
    private fun unavailable(call: PluginCall) { call.reject("Dropbox operation unavailable", "SETUP_REQUIRED") }

    private fun <T> result(call: PluginCall, result: SyncResult<T>, convert: (T) -> JSObject) {
        when (result) {
            is SyncResult.Success -> call.resolve(convert(result.value))
            is SyncResult.Failure -> reject(call, result)
        }
    }

    private fun reject(call: PluginCall, failure: SyncResult.Failure) {
        call.reject("Dropbox operation failed", failure.error.name,
            JSObject().put("retryAfterMillis", failure.retryAfterMillis ?: JSONObject.NULL))
    }

    private fun outcome(value: BackupOutcome) = JSObject()
        .put("uploaded", value.uploaded?.let(::backupJson) ?: JSONObject.NULL)
        .put("cleanupWarning", value.cleanupWarning?.name ?: JSONObject.NULL)

    private fun resetOutcome(value: PasswordResetOutcome) =
        JSObject().put("recovery", value.recovery?.let(::backupJson) ?: JSONObject.NULL)

    private fun previewJson(preview: RestorePreview) = JSObject().put("summary", preview.summary)
        .put("details", JSArray(preview.details)).put("canMerge", preview.canMerge)
        .put("canReplace", preview.canReplace)

    private fun preferences(sync: DropboxSync<*>, value: BackupPreferences) = JSObject()
        .put("maxBackupBytes", value.maxBackupBytes ?: JSONObject.NULL)
        .put("retentionCount", value.retentionCount ?: JSONObject.NULL)
        .put("showSize", sync.preferencePolicy.showSizeSettings && sync.preferencePolicy.allowSizeChanges)
        .put("showRetention", sync.preferencePolicy.showRetentionSettings && sync.preferencePolicy.allowRetentionChanges)
}

internal fun backupJson(file: BackupFile): JSObject = JSObject()
    .put("id", file.id).put("revision", file.revision).put("path", file.path)
    .put("size", file.size).put("contentHash", file.contentHash)
    .put("modifiedAt", Instant.ofEpochMilli(file.modifiedAtMillis).toString())
