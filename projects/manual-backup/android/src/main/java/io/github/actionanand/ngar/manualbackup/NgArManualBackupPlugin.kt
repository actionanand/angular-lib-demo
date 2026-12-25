package io.github.actionanand.ngar.manualbackup

import android.app.Activity
import android.content.Intent
import android.content.ClipData
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import com.actionanand.ar.dropboxsync.ManualBackupPasswordConfig
import com.actionanand.ar.dropboxsync.ManualBackupPasswordManager
import com.actionanand.ar.dropboxsync.ManualBackupPasswordState
import com.actionanand.ar.dropboxsync.ManualBackupRestoreResult
import com.actionanand.ar.dropboxsync.ManualBackupResult
import com.actionanand.ar.dropboxsync.PasswordPolicy
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Read current host authorization without capturing an Activity. */
interface ManualBackupHost {
    fun manualBackupAccessGeneration(namespace: String): String?
}

class ManualBackupFileProvider : FileProvider()

@CapacitorPlugin(name = "NgArManualBackup")
class NgArManualBackupPlugin : Plugin() {
    private data class Authorization(val namespace: String, val generation: String)
    private data class Prepared(val namespace: String, val authorization: String, val file: File, var shared: Boolean = false)
    private data class DocumentRequest(val call: PluginCall, val namespace: String, val id: String, val authorization: String,
        val callback: String, @Volatile var cancelled: Boolean = false, var stage: String = "waiting")
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prepared = mutableMapOf<String, Prepared>()
    private val authorizations = ConcurrentHashMap<String, Authorization>()
    private var documentRequest: DocumentRequest? = null
    private val passwordMutations = Mutex()

    @PluginMethod
    fun bindAuthorization(call: PluginCall) = guarded(call, bound = false) { namespace ->
        requirePrivateBridge()
        val generation = authorize(namespace)
        authorizations.entries.removeIf { it.value.namespace == namespace && it.value.generation != generation }
        val id = UUID.randomUUID().toString()
        authorizations[id] = Authorization(namespace, generation)
        call.resolve(JSObject().put("authorization", id))
    }

    @PluginMethod
    fun revokeAuthorization(call: PluginCall) {
        val token = call.getString("authorization")
        val authorization = token?.let(authorizations::get)
        if (token != null && authorization != null && authorization.namespace == call.getString("namespace")) {
            authorizations.remove(token, authorization)
        }
        call.resolve()
    }

    @PluginMethod
    fun verifyAuthorization(call: PluginCall) = guarded(call) { call.resolve() }

    @PluginMethod
    fun passwordState(call: PluginCall) = guarded(call) { namespace ->
        authorizeRequest(call, namespace)
        val result = manager(call, namespace).passwordState()
        authorizeRequest(call, namespace)
        when (result) {
            is ManualBackupResult.Success -> call.resolve(JSObject().put("state",
                if (result.value == ManualBackupPasswordState.CONFIGURED) "configured" else "not-configured"))
            is ManualBackupResult.Failure -> call.resolve(JSObject().put("state", "unavailable"))
        }
    }

    @PluginMethod
    fun password(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        authorizeRequest(call, namespace)
        val password = call.getString("password").orEmpty().toCharArray()
        val confirmation = call.getString("confirmation").orEmpty().toCharArray()
        val current = call.getString("current").orEmpty().toCharArray()
        try {
            passwordMutations.withLock {
                authorizeRequest(call, namespace)
                val manager = manager(call, namespace)
                val result = when (call.getString("action")) {
                    "create" -> manager.setPassword(password, confirmation)
                    "change" -> manager.changePassword(current, password, confirmation)
                    "reset" -> manager.resetPassword(password, confirmation, confirmed = call.getBoolean("consent") == true)
                    else -> fail("CONFLICT")
                }
                // Maven owns its internal credential lock and write. A success means it committed.
                result.value()
                call.resolve()
            }
        } finally {
            password.fill('\u0000')
            current.fill('\u0000')
            confirmation.fill('\u0000')
        }
    }

    @PluginMethod
    fun prepare(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val authorization = authorizeRequest(call, namespace)
        val filename = call.getString("filename") ?: fail("CONFLICT")
        if (filename.length !in 1..180 || filename.any { it == '/' || it == '\\' || it.isISOControl() } ||
            filename.all { it == '.' }) fail("CONFLICT")
        val input = readBridgeBytes(call, "maxDecodedBackupBytes")
        val encoded = try {
            authorizeRequest(call, namespace)
            manager(call, namespace).encode(input).value()
        } finally { input.fill(0) }
        var staging: File? = null
        try {
            authorizeRequest(call, namespace)
            val id = UUID.randomUUID().toString()
            val file = withContext(Dispatchers.IO) {
                val directory = backupDirectory()
                val cutoff = System.currentTimeMillis() - SHARE_TTL_MILLIS
                directory.listFiles()?.filter { it.lastModified() < cutoff }?.forEach { it.deleteRecursively() }
                val owner = File(directory, id)
                if (!owner.mkdir()) fail("STORAGE")
                staging = owner
                File(owner, filename).also { it.writeBytes(encoded) }
            }
            authorizeRequest(call, namespace)
            prepared[id] = Prepared(namespace, authorization, file)
            staging = null
            call.resolve(JSObject().put("id", id).put("size", file.length()))
        } finally {
            encoded.fill(0)
            staging?.let { directory -> withContext(NonCancellable + Dispatchers.IO) { removeCache(directory) } }
        }
    }

    @PluginMethod
    fun decode(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        authorizeRequest(call, namespace)
        val stored = readBridgeBytes(call, "maximumBytes")
        val password = call.getString("password")?.toCharArray()
        val result = try {
            authorizeRequest(call, namespace)
            manager(call, namespace).decodeForRestore(stored, password)
        } finally {
            stored.fill(0)
            password?.fill('\u0000')
        }
        when (result) {
            is ManualBackupRestoreResult.Success -> try {
                val encoded = encodeBridgeBytes(result.value)
                authorizeRequest(call, namespace)
                call.resolve(JSObject().put("bytes", encoded))
            } finally { result.value.fill(0) }
            is ManualBackupRestoreResult.Failure -> fail(result.error.name)
            is ManualBackupRestoreResult.PasswordPrompt -> fail(result.name)
        }
    }

    @PluginMethod
    fun pick(call: PluginCall) = guarded(call) {
        requirePrivateBridge()
        beginDocumentRequest(call, authorizeRequest(call, it), Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
        }, "picked")
    }

    @ActivityCallback
    private fun picked(call: PluginCall?, result: ActivityResult) {
        endDocumentRequest(call, "picked") ?: return
        if (call == null) return
        guarded(call) { namespace ->
            authorizeRequest(call, namespace)
            if (result.resultCode != Activity.RESULT_OK) return@guarded call.resolve(JSObject())
            val uri = result.data?.data ?: fail("STORAGE")
            val limit = limit(call, "maximumBytes")
            val bytes = withContext(Dispatchers.IO) {
                context.contentResolver.openInputStream(uri)?.use { input ->
                    val output = ByteArrayOutputStream()
                    val buffer = ByteArray(32 * 1024)
                    try {
                        var count = input.read(buffer)
                        while (count >= 0) {
                            if (output.size().toLong() + count > limit) fail("TOO_LARGE")
                            output.write(buffer, 0, count)
                            count = input.read(buffer)
                        }
                        output.toByteArray()
                    } finally { buffer.fill(0) }
                } ?: fail("STORAGE")
            }
            try {
                authorizeRequest(call, namespace)
                val name = withContext(Dispatchers.IO) {
                    context.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)
                        ?.use { if (it.moveToFirst()) it.getString(0) else null }
                }
                val encoded = encodeBridgeBytes(bytes)
                authorizeRequest(call, namespace)
                call.resolve(JSObject().put("bytes", encoded).put("filename", name ?: "Backup"))
            } finally { bytes.fill(0) }
        }
    }

    @PluginMethod
    fun save(call: PluginCall) = guarded(call) { namespace ->
        val entry = preparedFile(call, namespace)
        beginDocumentRequest(call, entry.authorization, Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/octet-stream"
            putExtra(Intent.EXTRA_TITLE, entry.file.name)
        }, "saved")
    }

    @ActivityCallback
    private fun saved(call: PluginCall?, result: ActivityResult) {
        val request = endDocumentRequest(call, "saved", keep = true) ?: return
        if (call == null) return
        guarded(call, onFinish = {
            if (documentRequest === request) documentRequest = null
        }) { namespace ->
            if (result.resultCode != Activity.RESULT_OK) {
                setSaveStage(request, "cancelled")
                return@guarded call.resolve(JSObject().put("delivery", "cancelled"))
            }
            val uri = result.data?.data ?: fail("STORAGE")
            setSaveStage(request, "selected")
            val file = preparedFile(call, namespace).file
            try {
                withContext(Dispatchers.IO) copy@{
                    file.inputStream().use { input ->
                        withContext(Dispatchers.Main.immediate) select@{
                            if (request.cancelled) return@select
                            authorizeRequest(call, namespace)
                            setSaveStage(request, "writing")
                        }
                        if (request.cancelled) return@copy
                        // The provider can commit or truncate as soon as it opens the destination.
                        withContext(NonCancellable) {
                            authorizeRequest(call, namespace)
                            context.contentResolver.openOutputStream(uri, "wt")?.use { output -> input.copyTo(output) }
                                ?: fail("STORAGE")
                        }
                    }
                }
                if (request.cancelled) return@guarded
                setSaveStage(request, "committed")
                call.resolve(JSObject().put("delivery", "saved"))
            } catch (error: Exception) {
                if (request.cancelled && error !is CancellationException) return@guarded
                if (error !is CancellationException) setSaveStage(request, "failed")
                throw error
            }
        }
    }

    @PluginMethod
    fun share(call: PluginCall) = guarded(call) { namespace ->
        val entry = preparedFile(call, namespace)
        val file = entry.file
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.ngar.manualbackup.files", file)
        val current = activity ?: fail("STORAGE")
        authorizeRequest(call, namespace)
        current.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "application/octet-stream"
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = ClipData.newRawUri(file.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }, null))
        entry.shared = true
        call.resolve(JSObject().put("delivery", "share-opened"))
    }

    @PluginMethod
    fun release(call: PluginCall) {
        scope.launch {
            val id = call.getString("id")
            if (id != null && prepared[id]?.namespace == call.getString("namespace")) {
                val entry = prepared.remove(id)
                if (entry != null && !entry.shared) withContext(Dispatchers.IO) { entry.file.parentFile?.let(::removeCache) }
            }
            // A file already granted to a recipient remains available until bounded cache cleanup.
            call.resolve()
        }
    }

    @PluginMethod
    fun cancelDocument(call: PluginCall) {
        scope.launch {
            val pending = documentRequest
            val accepted = pending != null && !pending.cancelled && pending.id == call.getString("requestId") &&
                pending.namespace == call.getString("namespace") && pending.authorization == call.getString("authorization") &&
                (pending.stage == "waiting" || pending.stage == "selected")
            if (accepted) {
                // Keep the slot until Android returns so a late result cannot settle a newer call.
                pending.cancelled = true
                if (pending.callback == "saved") setSaveStage(pending, "cancelled")
                pending.call.reject("Manual document request cancelled", "CANCELLED")
            }
            call.resolve(JSObject().put("accepted", accepted))
        }
    }

    private fun beginDocumentRequest(call: PluginCall, authorization: String, intent: Intent, callback: String) {
        if (documentRequest != null) fail("BUSY")
        if (activity == null) fail("STORAGE")
        val namespace = call.getString("namespace") ?: fail("PERMISSION")
        val id = call.getString("requestId") ?: fail("CONFLICT")
        documentRequest = DocumentRequest(call, namespace, id, authorization, callback)
        if (callback == "saved") documentRequest?.let { setSaveStage(it, "waiting") }
        try { startActivityForResult(call, intent, callback) } catch (error: RuntimeException) {
            documentRequest = null
            throw error
        }
    }

    private fun setSaveStage(request: DocumentRequest, stage: String) {
        request.stage = stage
        notifyListeners("saveProgress", JSObject().put("requestId", request.id).put("stage", stage))
    }

    private fun endDocumentRequest(call: PluginCall?, callback: String, keep: Boolean = false): DocumentRequest? {
        val request = documentRequest
        if (request?.callback == callback && request.cancelled) {
            documentRequest = null
            return null
        }
        if (call == null) return null
        if (request?.callback != callback || request.call.callbackId != call.callbackId) {
            if (bridge.getSavedCall(call.callbackId) != null) call.reject("Manual document request expired", "CANCELLED")
            return null
        }
        if (!keep) documentRequest = null
        return request
    }

    private fun preparedFile(call: PluginCall, namespace: String): Prepared {
        val authorization = authorizeRequest(call, namespace)
        val entry = prepared[call.getString("id")]?.takeIf { it.namespace == namespace && it.authorization == authorization }
            ?: fail("CONFLICT")
        if (!entry.file.isFile) fail("FILE_MISSING")
        return entry
    }

    private fun backupDirectory() = File(context.cacheDir, "ngar-manual-backups").apply {
        if (!isDirectory && !mkdirs() && !isDirectory) fail("STORAGE")
    }

    private fun removeCache(directory: File) {
        try { directory.deleteRecursively() } catch (_: SecurityException) { /* System cache eviction can retry. */ }
    }

    private fun manager(call: PluginCall, namespace: String): ManualBackupPasswordManager {
        val policy = call.getObject("passwordPolicy") ?: JSObject()
        return ManualBackupPasswordManager(context, ManualBackupPasswordConfig(
            datasetNamespace = namespace,
            maxStoredBytes = limit(call, "maximumBytes"),
            maxDecodedBytes = limit(call, "maxDecodedBackupBytes"),
            passwordProtectionEnabled = call.getBoolean("passwordProtection", true) == true,
            compressionEnabled = call.getBoolean("compressionEnabled", true) == true,
            passwordPolicy = PasswordPolicy(
                minimumLength = policy.optInt("minimumLength", 12), maximumLength = policy.optInt("maximumLength", 1024),
                requireUppercase = policy.optBoolean("requireUppercase"), requireLowercase = policy.optBoolean("requireLowercase"),
                requireNumber = policy.optBoolean("requireNumber"), requireSpecialCharacter = policy.optBoolean("requireSpecialCharacter"),
                rejectWeakPasswords = policy.optBoolean("rejectWeakPasswords", true),
            ),
            weakPasswordTerms = policy.optJSONArray("weakTerms")?.let { terms ->
                (0 until terms.length()).map(terms::getString).toSet()
            }.orEmpty(),
        ))
    }

    private fun limit(call: PluginCall, name: String): Long = call.data.optLong(name, MAX_BYTES)
        .takeIf { it in 1..MAX_BYTES } ?: fail("TOO_LARGE")

    private suspend fun readBridgeBytes(call: PluginCall, field: String): ByteArray = withContext(Dispatchers.IO) {
        val encoded = call.getString("bytes") ?: fail("INVALID_BACKUP")
        val limit = limit(call, field)
        if (encoded.length > ((limit + 2) / 3) * 4) fail("TOO_LARGE")
        val bytes = try { Base64.decode(encoded, Base64.NO_WRAP) } catch (_: IllegalArgumentException) { fail("INVALID_BACKUP") }
        if (bytes.size > limit) { bytes.fill(0); fail("TOO_LARGE") }
        bytes
    }

    private suspend fun encodeBridgeBytes(bytes: ByteArray) = withContext(Dispatchers.IO) {
        Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    private fun authorize(namespace: String, expectedGeneration: String? = null): String {
        if (!namespace.matches(Regex("[A-Za-z0-9_-]{1,64}"))) fail("PERMISSION")
        val generation = (context.applicationContext as? ManualBackupHost)?.manualBackupAccessGeneration(namespace)
            ?: fail("PERMISSION")
        if (expectedGeneration != null && generation != expectedGeneration) fail("PERMISSION")
        return generation
    }

    private fun requirePrivateBridge() {
        if (bridge.config.isLoggingEnabled) fail("PERMISSION")
    }

    private fun authorizeRequest(call: PluginCall, namespace: String): String {
        val token = call.getString("authorization") ?: fail("PERMISSION")
        val access = authorizations[token]?.takeIf { it.namespace == namespace } ?: fail("PERMISSION")
        authorize(namespace, access.generation)
        return token
    }

    private fun guarded(call: PluginCall, bound: Boolean = true, onFinish: () -> Unit = {}, action: suspend (String) -> Unit) {
        scope.launch {
            try {
                val namespace = call.getString("namespace") ?: fail("PERMISSION")
                if (bound) authorizeRequest(call, namespace)
                action(namespace)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: BackupFailure) {
                call.reject("Manual backup failed", error.code)
            } catch (_: SecurityException) {
                call.reject("Manual backup document access denied", "DOCUMENT_PERMISSION")
            } catch (_: FileNotFoundException) {
                call.reject("Manual backup file missing", "FILE_MISSING")
            } catch (_: IOException) {
                call.reject("Manual backup file unavailable", "STORAGE")
            } catch (_: android.content.ActivityNotFoundException) {
                call.reject("Manual backup destination unavailable", "STORAGE")
            } catch (_: IllegalArgumentException) {
                call.reject("Invalid manual backup configuration", "CONFLICT")
            } finally {
                onFinish()
            }
        }
    }

    private fun <T> ManualBackupResult<T>.value(): T = when (this) {
        is ManualBackupResult.Success -> value
        is ManualBackupResult.Failure -> fail(error.name)
    }

    override fun handleOnDestroy() {
        documentRequest?.takeIf { !it.cancelled && (it.stage == "waiting" || it.stage == "selected") }
            ?.call?.reject("Manual document request interrupted", "CANCELLED")
        documentRequest = null
        val unshared = prepared.values.filterNot { it.shared }.mapNotNull { it.file.parentFile }
        prepared.clear()
        authorizations.clear()
        scope.cancel()
        CoroutineScope(Dispatchers.IO).launch { unshared.forEach(::removeCache) }
        super.handleOnDestroy()
    }

    private class BackupFailure(val code: String) : Exception()
    private fun fail(code: String): Nothing = throw BackupFailure(code)

    private companion object {
        const val MAX_BYTES = 64L * 1024 * 1024
        const val SHARE_TTL_MILLIS = 24L * 60 * 60 * 1000
    }
}
