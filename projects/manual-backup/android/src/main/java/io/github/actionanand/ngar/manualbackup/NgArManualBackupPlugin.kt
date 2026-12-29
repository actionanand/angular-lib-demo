package io.github.actionanand.ngar.manualbackup

import android.app.Activity
import android.content.Intent
import android.content.ClipData
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.MimeTypeMap
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import com.actionanand.ar.dropboxsync.AuthorizedBackupPasswordResult
import com.actionanand.ar.dropboxsync.BackupAuthorization
import com.actionanand.ar.dropboxsync.BackupAuthorizationRevoked
import com.actionanand.ar.dropboxsync.BiometricResetAuthentication
import com.actionanand.ar.dropboxsync.BiometricResetAuthorization
import com.actionanand.ar.dropboxsync.BiometricResetPolicy
import com.actionanand.ar.dropboxsync.ManualBackupPasswordConfig
import com.actionanand.ar.dropboxsync.ManualBackupFileResult
import com.actionanand.ar.dropboxsync.PreparedManualBackup
import com.actionanand.ar.dropboxsync.ManualBackupPasswordManager
import com.actionanand.ar.dropboxsync.ManualBackupPasswordState
import com.actionanand.ar.dropboxsync.ManualBackupRestoreResult
import com.actionanand.ar.dropboxsync.ManualBackupResult
import com.actionanand.ar.dropboxsync.PasswordPolicy
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Read current host authorization without capturing an Activity. */
interface ManualBackupHost {
    fun manualBackupAccessGeneration(namespace: String): String?
}

/** The application owns a Maven coordinator per dataset and revokes it at the actual host lock. */
interface CoordinatedManualBackupHost : ManualBackupHost {
    fun manualBackupAuthorization(namespace: String): BackupAuthorization?
}

interface ManualBackupBiometricHost : CoordinatedManualBackupHost {
    fun manualBackupBiometricPolicy(namespace: String): BiometricResetPolicy?
}

class ManualBackupFileProvider : FileProvider()

@CapacitorPlugin(name = "NgArManualBackup")
class NgArManualBackupPlugin : Plugin() {
    private data class Authorization(val namespace: String, val generation: String, val native: BackupAuthorization?,
        val requireEncryptedRestore: Boolean)
    private data class Prepared(val namespace: String, val authorization: String, val filename: String,
        val restoreExtensions: Set<String>?, val file: File? = null, val handle: PreparedManualBackup? = null,
        var shareCopy: File? = null, var sharing: Boolean = false) {
        val size: Long get() = handle?.sizeBytes ?: requireNotNull(file).length()
        fun <T> withInput(read: (InputStream) -> T): T = if (handle == null) {
            requireNotNull(file).inputStream().use(read)
        } else handle.useFile { it.inputStream().use(read) }
    }
    private data class Source(val owner: Authorization, val token: String, val staged: ManualFileStaging,
        val selected: Boolean, var busy: Boolean = false)
    private data class Download(val owner: Authorization, val token: String, val handle: PreparedManualBackup,
        var offset: Long = 0, var busy: Boolean = false)
    private data class FileWork(val token: String, val job: Job)
    private data class ResetProof(val id: String, val namespace: String, val token: String, val request: String,
        val manager: ManualBackupPasswordManager, val grant: BiometricResetAuthorization, val expiry: Job)
    private data class BiometricObserver(val id: String?, val job: Job)
    private data class DocumentRequest(val call: PluginCall, val namespace: String, val id: String, val authorization: String,
        val saving: Boolean, val lifecycle: ManualDocumentLifecycle = ManualDocumentLifecycle(),
        var launcher: ActivityResultLauncher<Intent>? = null)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val prepared = mutableMapOf<String, Prepared>()
    private val authorizations = ConcurrentHashMap<String, Authorization>()
    private val sources = mutableMapOf<String, Source>()
    private val downloads = mutableMapOf<String, Download>()
    private val fileJobs = mutableMapOf<String, FileWork>()
    private var resetProof: ResetProof? = null
    private var submittingProof: ResetProof? = null
    private var biometricPrompt: Job? = null
    private val policyObservers = mutableMapOf<String, BiometricObserver>()
    private var documentRequest: DocumentRequest? = null
    private val passwordMutations = Mutex()
    private val workspace = lazy { ManualBackupWorkspace.open(context.cacheDir) }

    override fun load() {
        super.load()
        scope.launch(Dispatchers.IO) {
            try { workspace.value } catch (_: IOException) { /* Retry when file storage is requested. */ }
            catch (_: SecurityException) { /* Storage operations report the typed failure. */ }
        }
    }

    @PluginMethod
    fun bindAuthorization(call: PluginCall) = guarded(call, bound = false) { namespace ->
        requirePrivateBridge()
        val generation = authorize(namespace)
        val stale = authorizations.filterValues { it.namespace == namespace && it.generation != generation }
        stale.forEach { (token, old) -> if (authorizations.remove(token, old)) retireFiles(token) }
        val id = UUID.randomUUID().toString()
        val host = context.applicationContext as? CoordinatedManualBackupHost
        val captured = host?.let { it.manualBackupAuthorization(namespace) ?: fail("PERMISSION") }
        captured?.requireCurrent()
        authorize(namespace, generation)
        val strictRestore = when (val requested = call.data.opt("requireEncryptedRestore")) {
            null -> false
            is Boolean -> requested
            else -> fail("CONFIGURATION")
        }
        authorizations[id] = Authorization(namespace, generation, captured, strictRestore)
        call.resolve(JSObject().put("authorization", id).put("requireEncryptedRestore", strictRestore))
    }

    @PluginMethod
    fun revokeAuthorization(call: PluginCall) {
        val token = call.getString("authorization")
        val authorization = token?.let(authorizations::get)
        if (token != null && authorization != null && authorization.namespace == call.getString("namespace")) {
            if (authorizations.remove(token, authorization)) scope.launch { retireFiles(token) }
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
                val captured = captureAuthorization(call, namespace).native
                val manager = manager(call, namespace)
                val action = call.getString("action")
                val consent = call.getBoolean("consent") == true
                val proofId = call.getString("biometricProof")
                if (proofId != null) {
                    if (action != "reset" || !consent) fail("CONFLICT")
                    val proof = resetProof?.takeIf { it.id == proofId && it.token == call.getString("authorization") }
                        ?: fail("PERMISSION")
                    resetProof = null
                    submittingProof = proof
                    try {
                        proof.manager.resetPasswordWithBiometrics(password, confirmation, true, proof.grant).requireCommitted()
                    } finally { retireProof(proof.id, proof.token) }
                } else if (captured != null) when (action) {
                    "create" -> manager.setPassword(password, confirmation, captured)
                    "change" -> manager.changePassword(current, password, confirmation, captured)
                    "reset" -> manager.resetPassword(password, confirmation, consent, captured)
                    else -> fail("CONFLICT")
                }.requireCommitted() else when (action) {
                    "create" -> manager.setPassword(password, confirmation)
                    "change" -> manager.changePassword(current, password, confirmation)
                    "reset" -> manager.resetPassword(password, confirmation, confirmed = consent)
                    else -> fail("CONFLICT")
                }.value()
                call.resolve()
            }
        } finally {
            password.fill('\u0000')
            current.fill('\u0000')
            confirmation.fill('\u0000')
        }
    }

    @PluginMethod
    fun biometricAvailability(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val token = authorizeRequest(call, namespace)
        val observation = call.getString("observationId")
        val policy = biometricPolicy(namespace)
        val current = activity ?: fail("PERMISSION")
        val manager = manager(call, namespace)
        val status = manager.biometricResetAvailability(current, policy)
        val previous = policyObservers[token]
        if (previous?.id != observation || (previous == null && policy != null)) {
            policyObservers.remove(token)?.job?.cancel()
            if (policy != null) {
                val job = scope.launch {
                    var last = status
                    policy.enabled.collect {
                        try { authorizeRequest(call, namespace) } catch (_: BackupFailure) { return@collect }
                        catch (_: BackupAuthorizationRevoked) { return@collect }
                        val updated = manager.biometricResetAvailability(current, policy)
                        if (last != updated) {
                            last = updated
                            notifyListeners("manualBiometricAvailability", JSObject().put("namespace", namespace)
                                .put("authorization", token).put("observationId", observation).put("status", updated.name))
                        }
                    }
                }
                policyObservers[token] = BiometricObserver(observation, job)
            }
        }
        call.resolve(JSObject().put("status", status.name))
    }

    @PluginMethod
    fun stopBiometricAvailability(call: PluginCall) = guarded(call) { namespace ->
        val token = authorizeRequest(call, namespace)
        val id = call.getString("observationId") ?: fail("CONFLICT")
        if (policyObservers[token]?.id == id) policyObservers.remove(token)?.job?.cancel()
        call.resolve()
    }

    @PluginMethod
    fun authenticateBiometricReset(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val token = authorizeRequest(call, namespace)
        val host = captureAuthorization(call, namespace).native ?: fail("PERMISSION")
        val policy = biometricPolicy(namespace) ?: fail("PERMISSION")
        val current = activity ?: fail("PERMISSION")
        val manager = manager(call, namespace)
        val request = call.getString("requestId") ?: fail("CONFLICT")
        if (biometricPrompt != null || fileJobs.containsKey(request)) fail("BUSY")
        val prompt = requireNotNull(currentCoroutineContext()[Job])
        biometricPrompt = prompt
        fileJobs[request] = FileWork(token, prompt)
        try {
            when (val result = manager.authenticateBiometricReset(current, policy, host,
                call.getString("title") ?: "Verify identity", call.getString("cancel") ?: "Cancel")) {
                is BiometricResetAuthentication.Verified -> {
                    val grant = result.authorization
                    try {
                        currentCoroutineContext().ensureActive()
                        authorizeRequest(call, namespace)
                        if (!policy.enabled.value) fail("PERMISSION")
                        retireProof(resetProof?.id, resetProof?.token)
                        val id = UUID.randomUUID().toString()
                        val expiry = scope.launch(start = CoroutineStart.LAZY) {
                            // Observe disablement on the emitting thread before returning to Main to retire the proof.
                            withTimeoutOrNull(60_000) { withContext(Dispatchers.Unconfined) { policy.enabled.first { !it } } }
                            retireProof(id, token)
                        }
                        resetProof = ResetProof(id, namespace, token, request, manager, grant, expiry)
                        expiry.start()
                        call.resolve(JSObject().put("id", id))
                    } catch (error: Exception) { grant.close(); throw error }
                }
                BiometricResetAuthentication.Cancelled -> fail("CANCELLED")
                is BiometricResetAuthentication.Unavailable -> fail(if (result.reason.name == "BUSY") "BUSY" else "PERMISSION")
                is BiometricResetAuthentication.Failed -> fail("PERMISSION")
            }
        } catch (error: CancellationException) {
            if (scope.isActive) call.reject("Biometric request cancelled", "CANCELLED")
            throw error
        } finally {
            fileJobs.remove(request)
            if (biometricPrompt === prompt) biometricPrompt = null
        }
    }

    @PluginMethod
    fun releaseBiometricProof(call: PluginCall) {
        scope.launch { retireProof(call.getString("id"), call.getString("authorization")); call.resolve() }
    }

    private fun biometricPolicy(namespace: String) =
        (context.applicationContext as? ManualBackupBiometricHost)?.manualBackupBiometricPolicy(namespace)

    private fun retireProof(id: String?, token: String?) {
        val proof = sequenceOf(resetProof, submittingProof).filterNotNull()
            .firstOrNull { it.id == id && it.token == token } ?: return
        if (resetProof === proof) resetProof = null
        if (submittingProof === proof) submittingProof = null
        proof.expiry.cancel()
        proof.grant.close()
        notifyListeners("manualBiometricProofRetired", JSObject().put("namespace", proof.namespace)
            .put("authorization", proof.token).put("requestId", proof.request).put("id", proof.id))
    }

    @PluginMethod
    fun prepare(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val authorization = authorizeRequest(call, namespace)
        val extensions = restoreExtensions(call)
        val filename = backupFilename(call, extensions)
        val input = readBridgeBytes(call, "maxDecodedBackupBytes")
        val encoded = try {
            authorizeRequest(call, namespace)
            val manager = manager(call, namespace)
            val grant = captureAuthorization(call, namespace).native
            (if (grant == null) manager.encode(input) else manager.encode(input, grant)).value()
        } finally { input.fill(0) }
        var staging: File? = null
        try {
            authorizeRequest(call, namespace)
            val id = UUID.randomUUID().toString()
            val file = withContext(Dispatchers.IO) {
                val directory = workspace.value.directory
                val owner = File(directory, id)
                if (!owner.mkdir()) fail("STORAGE")
                staging = owner
                File(owner, filename).also { it.writeBytes(encoded) }
            }
            authorizeRequest(call, namespace)
            prepared[id] = Prepared(namespace, authorization, filename, extensions, file)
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
        validateRestoreName(call, call.getString("filename"))
        val stored = readBridgeBytes(call, "maximumBytes")
        val password = call.getString("password")?.toCharArray()
        val result = try {
            authorizeRequest(call, namespace)
            val manager = manager(call, namespace)
            val grant = captureAuthorization(call, namespace).native
            if (grant == null) manager.decodeForRestore(stored, password) else manager.decodeForRestore(stored, password, grant)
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
    fun beginFile(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        if (call.getBoolean("restore") == true) validateRestoreName(call, call.getString("filename"))
        val token = authorizeRequest(call, namespace)
        val owner = captureAuthorization(call, namespace)
        val size = exactNumber(call, "size")
        val limit = limit(call, if (call.getBoolean("restore") == true) "maximumBytes" else "maxDecodedBackupBytes", true)
        if (size !in 0..limit) fail("TOO_LARGE")
        val id = UUID.randomUUID().toString()
        val directory = withContext(Dispatchers.IO) { workspace.value.directory }
        authorizeRequest(call, namespace)
        if (sources.values.count { it.token == token } >= 2) fail("BUSY")
        val file = File.createTempFile("stage-", ".data", directory)
        sources[id] = Source(owner, token, ManualFileStaging(file, size), call.getBoolean("restore") == true)
        call.resolve(JSObject().put("id", id))
    }

    @PluginMethod
    fun appendFile(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        useSource(call, namespace) { source ->
            val encoded = call.getString("bytes") ?: fail("INVALID_BACKUP")
            if (encoded.length !in 4..(MANUAL_CHUNK_BYTES / 3 * 4)) fail("TOO_LARGE")
            val offset = exactNumber(call, "offset")
            withContext(Dispatchers.IO) {
                val bytes = Base64.decode(encoded, Base64.NO_WRAP)
                try { source.staged.append(offset, bytes) { authorizeRequest(call, namespace) } }
                finally { bytes.fill(0) }
            }
            authorizeRequest(call, namespace)
        }
        call.resolve()
    }

    @PluginMethod
    fun prepareFile(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val token = authorizeRequest(call, namespace)
        val extensions = restoreExtensions(call)
        val filename = backupFilename(call, extensions)
        val id = UUID.randomUUID().toString()
        useSource(call, namespace) { source ->
            if (source.selected) fail("CONFLICT")
            val handle = manager(call, namespace, true).encodeFile(source.staged.verifiedSource(), source.owner.native).value()
            retainFile(call, namespace, handle) {
                if (sources[call.getString("id")] !== source) fail("CANCELLED")
                prepared[id] = Prepared(namespace, token, filename, extensions, handle = handle)
                call.resolve(JSObject().put("id", id).put("size", handle.sizeBytes))
            }
        }
    }

    @PluginMethod
    fun decodeFile(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val token = authorizeRequest(call, namespace)
        if (downloads.values.any { it.token == token }) fail("BUSY")
        val password = call.getString("password")?.toCharArray()
        try {
            useSource(call, namespace) { source ->
                if (!source.selected) fail("CONFLICT")
                val file = source.staged.verifiedSource()
                authorizeRequest(call, namespace)
                val handle = manager(call, namespace, true).decodeFileForRestore(file, password, source.owner.native).value()
                retainFile(call, namespace, handle) {
                    if (sources[call.getString("id")] !== source) fail("CANCELLED")
                    val id = UUID.randomUUID().toString()
                    downloads[id] = Download(source.owner, token, handle)
                    call.resolve(JSObject().put("id", id).put("size", handle.sizeBytes))
                }
            }
        } finally { password?.fill('\u0000') }
    }

    @PluginMethod
    fun readFileChunk(call: PluginCall) = guarded(call) { namespace ->
        requirePrivateBridge()
        val token = authorizeRequest(call, namespace)
        val offset = exactNumber(call, "offset")
        if (call.getBoolean("selection") == true) {
            return@guarded useSource(call, namespace, requestId = UUID.randomUUID().toString()) { source ->
                if (!source.selected || offset !in 0 until source.staged.size) fail("CONFLICT")
                val count = minOf(MANUAL_CHUNK_BYTES.toLong(), source.staged.size - offset).toInt()
                val bytes = withContext(Dispatchers.IO) { readChunk(source.staged.verifiedSource(), offset, count) }
                authorizeRequest(call, namespace)
                if (sources[call.getString("id")] !== source) fail("CANCELLED")
                call.resolve(JSObject().put("bytes", bytes))
            }
        }
        val file = downloads[call.getString("id")]?.takeIf { it.token == token && it.owner.namespace == namespace } ?: fail("CONFLICT")
        if (file.busy || offset != file.offset || file.offset >= file.handle.sizeBytes) fail("CONFLICT")
        val count = minOf(MANUAL_CHUNK_BYTES.toLong(), file.handle.sizeBytes - file.offset).toInt()
        file.busy = true
        try {
            val bytes = withContext(Dispatchers.IO) {
                file.handle.useFile { path -> readChunk(path, offset, count) }
            }
            authorizeRequest(call, namespace)
            if (downloads[call.getString("id")] !== file) fail("CANCELLED")
            file.offset += count
            call.resolve(JSObject().put("bytes", bytes))
        } finally { file.busy = false }
    }

    @PluginMethod
    fun cancelFileOperation(call: PluginCall) {
        scope.launch {
            val job = fileJobs[call.getString("requestId")]?.takeIf { it.token == call.getString("authorization") }
            job?.job?.cancel()
            call.resolve()
        }
    }

    private fun readChunk(path: File, offset: Long, count: Int): String {
        val block = ByteArray(count)
        try {
            RandomAccessFile(path, "r").use { read -> read.seek(offset); read.readFully(block) }
            return Base64.encodeToString(block, Base64.NO_WRAP)
        } finally { block.fill(0) }
    }

    private fun exactNumber(call: PluginCall, key: String): Long {
        val number = call.data.opt(key) as? Number ?: fail("CONFLICT")
        return number.toLong().takeIf { it.toDouble() == number.toDouble() && it in 0..FILE_MAX_BYTES } ?: fail("CONFLICT")
    }

    private suspend fun useSource(call: PluginCall, namespace: String, requestId: String? = call.getString("requestId"),
        action: suspend (Source) -> Unit) {
        val token = authorizeRequest(call, namespace)
        val id = call.getString("id") ?: fail("CONFLICT")
        val source = sources[id]?.takeIf { it.token == token && it.owner.namespace == namespace } ?: fail("CONFLICT")
        val request = requestId ?: fail("CONFLICT")
        if (source.busy || fileJobs.containsKey(request)) fail("BUSY")
        val job = FileWork(token, requireNotNull(currentCoroutineContext()[Job]))
        fileJobs[request] = job
        source.busy = true
        try {
            action(source)
        } catch (error: CancellationException) {
            if (scope.isActive) call.reject("Manual file request cancelled", "CANCELLED")
            throw error
        } finally {
            fileJobs.remove(request)
            source.busy = false
            if (sources[id] !== source) withContext(NonCancellable + Dispatchers.IO) { removeCache(source.staged.file) }
        }
    }

    private suspend fun retainFile(call: PluginCall, namespace: String, handle: PreparedManualBackup, retain: () -> Unit) {
        try {
            currentCoroutineContext().ensureActive()
            authorizeRequest(call, namespace)
            retain()
        } catch (error: Exception) {
            withContext(NonCancellable + Dispatchers.IO) { closeFile(handle) }
            throw error
        }
    }

    private suspend fun stageSelection(request: DocumentRequest, namespace: String, uri: android.net.Uri, name: String) {
        val call = request.call
        val owner = captureAuthorization(call, namespace)
        val token = authorizeRequest(call, namespace)
        val directory = withContext(Dispatchers.IO) { workspace.value.directory }
        if (!request.lifecycle.canDeliver) return
        authorizeRequest(call, namespace)
        if (sources.values.count { it.token == token } >= 2) fail("BUSY")
        val file = File.createTempFile("selection-", ".data", directory)
        var retained = false
        try {
            val size = withContext(Dispatchers.IO) {
                val coroutine = currentCoroutineContext()
                fun check() {
                    coroutine.ensureActive()
                    if (!request.lifecycle.canDeliver) fail("CANCELLED")
                    authorizeRequest(call, namespace)
                }
                check()
                val limit = limit(call, "maximumBytes", true)
                val resolver = context.contentResolver
                val input = resolver.openInputStream(uri) ?: fail("STORAGE")
                copyManualSelection(input, file, limit, ::check) { fail("TOO_LARGE") }
            }
            if (!request.lifecycle.canDeliver) return
            authorizeRequest(call, namespace)
            val id = UUID.randomUUID().toString()
            val staged = ManualFileStaging(file, size, size)
            sources[id] = Source(owner, token, staged, selected = true)
            retained = true
            call.resolve(JSObject().put("id", id).put("size", size).put("filename", name))
        } finally { if (!retained) withContext(NonCancellable + Dispatchers.IO) { removeCache(file) } }
    }

    @PluginMethod
    fun pick(call: PluginCall) = guarded(call) {
        requirePrivateBridge()
        val extensions = restoreExtensions(call)
        beginDocumentRequest(call, authorizeRequest(call, it), Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            // A custom extension may arrive as any application MIME type.
            val otherTypes = extensions.orEmpty().mapNotNull(MimeTypeMap.getSingleton()::getMimeTypeFromExtension)
                .filterNot { mime -> mime.startsWith("application/") }.distinct()
            type = if (extensions != null && otherTypes.isEmpty()) "application/*" else "*/*"
            if (otherTypes.isNotEmpty()) {
                putExtra(Intent.EXTRA_MIME_TYPES, (listOf("application/*") + otherTypes).toTypedArray())
            }
        }, saving = false)
    }

    private fun restoreExtensions(call: PluginCall): Set<String>? {
        val values = call.getArray("restoreExtensions") ?: return null
        val extensions = (0 until values.length()).map { values.optString(it).lowercase(java.util.Locale.ROOT) }
        if (extensions.isEmpty() || extensions.any { !it.matches(Regex("[a-z0-9]{1,16}")) }) fail("CONFIGURATION")
        return extensions.toSet()
    }

    private fun backupFilename(call: PluginCall, extensions: Set<String>?): String {
        val name = call.getString("filename") ?: fail("CONFIGURATION")
        if (!isSafeManualBackupFilename(name) ||
            (extensions != null && !isAllowedRestoreFilename(name, extensions))) fail("CONFIGURATION")
        return name
    }

    private fun documentDisplayName(uri: android.net.Uri): String? =
        context.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { if (it.moveToFirst()) it.getString(0) else null }

    private fun validateRestoreName(call: PluginCall, name: String?) {
        val extensions = restoreExtensions(call) ?: return
        if (!isAllowedRestoreFilename(name, extensions)) fail("INVALID_FILENAME")
    }

    private fun picked(request: DocumentRequest, result: ActivityResult) {
        val call = request.call
        guardedDocument(request) { namespace ->
            if (result.resultCode != Activity.RESULT_OK) return@guardedDocument call.resolve(JSObject())
            val uri = result.data?.data ?: fail("STORAGE")
            val displayName = withContext(Dispatchers.IO) { documentDisplayName(uri) }
            if (!request.lifecycle.canDeliver) return@guardedDocument
            authorizeRequest(call, namespace)
            validateRestoreName(call, displayName)
            val name = displayName ?: "Backup"
            if (call.getBoolean("fileBacked") == true) {
                return@guardedDocument stageSelection(request, namespace, uri, name)
            }
            val limit = limit(call, "maximumBytes")
            val response = withContext(Dispatchers.IO) {
                val coroutine = currentCoroutineContext()
                fun checkRead() {
                    coroutine.ensureActive()
                    if (!request.lifecycle.canDeliver) fail("CANCELLED")
                    authorizeRequest(call, namespace)
                }
                checkRead()
                val input = context.contentResolver.openInputStream(uri) ?: fail("STORAGE")
                val bytes = request.lifecycle.read(input, limit, ::checkRead) { fail("TOO_LARGE") }
                try {
                    checkRead()
                    JSObject().put("bytes", Base64.encodeToString(bytes, Base64.NO_WRAP)).put("filename", name)
                } finally { bytes.fill(0) }
            }
            if (!request.lifecycle.canDeliver) return@guardedDocument
            authorizeRequest(call, namespace)
            call.resolve(response)
        }
    }

    @PluginMethod
    fun save(call: PluginCall) = guarded(call) { namespace ->
        val entry = preparedFile(call, namespace)
        beginDocumentRequest(call, entry.authorization, Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/octet-stream"
            putExtra(Intent.EXTRA_TITLE, entry.filename)
        }, saving = true)
    }

    private fun saved(request: DocumentRequest, result: ActivityResult) {
        val call = request.call
        guardedDocument(request) { namespace ->
            if (result.resultCode != Activity.RESULT_OK) {
                setSaveStage(request, "cancelled")
                return@guardedDocument call.resolve(JSObject().put("delivery", "cancelled"))
            }
            val uri = result.data?.data ?: fail("STORAGE")
            setSaveStage(request, "selected")
            val entry = preparedFile(call, namespace)
            try {
                entry.restoreExtensions?.let { extensions ->
                    val name = withContext(Dispatchers.IO) { documentDisplayName(uri) }
                    if (!request.lifecycle.canDeliver) return@guardedDocument
                    authorizeRequest(call, namespace)
                    if (!isAllowedRestoreFilename(name, extensions)) fail("INVALID_FILENAME")
                }
                val committed = withContext(NonCancellable + Dispatchers.IO) {
                    if (!request.lifecycle.canDeliver) return@withContext false
                    entry.withInput { input ->
                        request.lifecycle.write(input, { authorizeRequest(call, namespace) }, {
                            scope.launch { if (request.lifecycle.canDeliver) setSaveStage(request, "writing") }
                        }) { context.contentResolver.openOutputStream(uri, "wt") ?: fail("STORAGE") }
                    }
                }
                if (!committed || !request.lifecycle.canDeliver) return@guardedDocument
                setSaveStage(request, "committed")
                call.resolve(JSObject().put("delivery", "saved"))
            } catch (error: Exception) {
                if (error !is CancellationException && request.lifecycle.canDeliver) setSaveStage(request, "failed")
                throw error
            }
        }
    }

    @PluginMethod
    fun share(call: PluginCall) = guarded(call) { namespace ->
        val entry = preparedFile(call, namespace)
        if (entry.sharing) fail("BUSY")
        entry.sharing = true
        var unpublished: File? = null
        try {
            val file = entry.shareCopy ?: createShareCopy(entry, call, namespace).also { unpublished = it }
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.ngar.manualbackup.files", file)
            val current = activity ?: fail("STORAGE")
            authorizeRequest(call, namespace)
            current.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                type = "application/octet-stream"
                putExtra(Intent.EXTRA_STREAM, uri)
                clipData = ClipData.newRawUri(file.name, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }, null))
            entry.shareCopy = file
            unpublished = null
            call.resolve(JSObject().put("delivery", "share-opened"))
        } finally {
            entry.sharing = false
            unpublished?.parentFile?.let { directory -> withContext(NonCancellable + Dispatchers.IO) { removeCache(directory) } }
        }
    }

    @PluginMethod
    fun release(call: PluginCall) {
        scope.launch {
            val id = call.getString("id")
            if (id != null && prepared[id]?.namespace == call.getString("namespace")) {
                val entry = prepared.remove(id)
                if (entry != null) withContext(NonCancellable + Dispatchers.IO) { closePrepared(entry) }
            }
            if (id != null) releaseFileReference(id, call.getString("namespace"), call.getString("authorization"))
            // A file already granted to a recipient remains in platform-managed private cache.
            call.resolve()
        }
    }

    private suspend fun createShareCopy(entry: Prepared, call: PluginCall, namespace: String): File {
        val (target, share) = withContext(Dispatchers.IO) {
            val name = UUID.randomUUID().toString()
            File(workspace.value.directory, name) to File(shareDirectory(), name)
        }
        try {
            withContext(Dispatchers.IO) {
                if (!target.mkdir()) fail("STORAGE")
                val coroutine = currentCoroutineContext()
                File(target, entry.filename).also { copy ->
                    entry.withInput { input ->
                        copyManualSelection(input, copy, entry.size, {
                            coroutine.ensureActive()
                            authorizeRequest(call, namespace)
                        }) { fail("STORAGE") }
                    }
                }
            }
            authorizeRequest(call, namespace)
            if (prepared[call.getString("id")] !== entry) fail("CANCELLED")
            Files.move(target.toPath(), share.toPath(), ATOMIC_MOVE)
            return File(share, entry.filename)
        } catch (error: Exception) {
            withContext(NonCancellable + Dispatchers.IO) { removeCache(target) }
            throw error
        }
    }

    private suspend fun releaseFileReference(id: String, namespace: String?, token: String?) {
        val source = sources[id]?.takeIf { it.owner.namespace == namespace && it.token == token }
        val download = downloads[id]?.takeIf { it.owner.namespace == namespace && it.token == token }
        if (source != null) sources.remove(id)
        if (download != null) downloads.remove(id)
        val unusedFile = source?.takeUnless { it.busy }?.staged?.file
        withContext(NonCancellable + Dispatchers.IO) {
            if (unusedFile != null) removeCache(unusedFile)
            if (download != null) closeFile(download.handle)
        }
    }

    private suspend fun retireFiles(token: String) {
        policyObservers.remove(token)?.job?.cancel()
        retireProof(resetProof?.id, token)
        retireProof(submittingProof?.id, token)
        fileJobs.values.filter { it.token == token }.forEach { it.job.cancel() }
        val sourceIds = sources.filterValues { it.token == token }.keys.toList()
        val downloadIds = downloads.filterValues { it.token == token }.keys.toList()
        sourceIds.forEach { releaseFileReference(it, sources[it]?.owner?.namespace, token) }
        downloadIds.forEach { releaseFileReference(it, downloads[it]?.owner?.namespace, token) }
        val exports = prepared.filterValues { it.authorization == token }.mapNotNull { prepared.remove(it.key) }
        withContext(NonCancellable + Dispatchers.IO) { exports.forEach(::closePrepared) }
    }

    private fun closeFile(handle: PreparedManualBackup) {
        try { handle.close() } catch (_: IOException) {
            try { handle.close() } catch (_: IOException) { /* The platform can evict private cache. */ }
        }
    }

    private fun closePrepared(entry: Prepared) {
        entry.handle?.let(::closeFile)
        entry.file?.parentFile?.let(::removeCache)
    }

    @PluginMethod
    fun cancelDocument(call: PluginCall) {
        scope.launch {
            val pending = documentRequest
            val accepted = pending != null && pending.id == call.getString("requestId") &&
                pending.namespace == call.getString("namespace") && pending.authorization == call.getString("authorization") &&
                pending.lifecycle.cancel()
            if (accepted) {
                // Keep the slot until Android returns so a late result cannot settle a newer call.
                if (pending.saving) setSaveStage(pending, "cancelled")
                pending.call.reject("Manual document request cancelled", "CANCELLED")
            }
            call.resolve(JSObject().put("accepted", accepted))
        }
    }

    private fun beginDocumentRequest(call: PluginCall, authorization: String, intent: Intent, saving: Boolean) {
        if (documentRequest != null) fail("BUSY")
        if (activity == null) fail("STORAGE")
        val namespace = call.getString("namespace") ?: fail("PERMISSION")
        val id = call.getString("requestId") ?: fail("CONFLICT")
        val request = DocumentRequest(call, namespace, id, authorization, saving)
        documentRequest = request
        // A recreated bridge must never route a retired Android result to a new caller.
        try {
            val launcher = activity.activityResultRegistry.register("ng-ar-manual-${UUID.randomUUID()}",
                ActivityResultContracts.StartActivityForResult()) { result ->
                // Let the registry finish dispatch before removing its request-code mapping.
                request.launcher?.let { completed -> mainHandler.post { completed.unregister() } }
                request.launcher = null
                if (documentRequest === request) {
                    val next = if (saving) ManualDocumentLifecycle.Stage.SELECTED else ManualDocumentLifecycle.Stage.READING
                    if (request.lifecycle.receive(next)) {
                        if (saving) saved(request, result) else picked(request, result)
                    } else if (request.lifecycle.stage == ManualDocumentLifecycle.Stage.CANCELLED) {
                        documentRequest = null
                    }
                }
            }
            request.launcher = launcher
            if (saving) setSaveStage(request, "waiting")
            launcher.launch(intent)
        } catch (error: RuntimeException) {
            request.launcher?.unregister()
            documentRequest = null
            throw error
        }
    }

    private fun setSaveStage(request: DocumentRequest, stage: String) {
        notifyListeners("saveProgress", JSObject().put("requestId", request.id).put("stage", stage))
    }

    private fun guardedDocument(request: DocumentRequest, action: suspend (String) -> Unit) = guarded(request.call,
        onFinish = { if (documentRequest === request) documentRequest = null },
        canDeliver = { request.lifecycle.canDeliver }, action = action)

    private fun preparedFile(call: PluginCall, namespace: String): Prepared {
        val authorization = authorizeRequest(call, namespace)
        val entry = prepared[call.getString("id")]?.takeIf { it.namespace == namespace && it.authorization == authorization }
            ?: fail("CONFLICT")
        if (entry.file?.isFile == false) fail("FILE_MISSING")
        return entry
    }

    private fun shareDirectory() = File(context.cacheDir, "ngar-manual-shares").apply {
        if (!isDirectory && !mkdirs() && !isDirectory) fail("STORAGE")
    }

    private fun removeCache(directory: File) {
        try { directory.deleteRecursively() } catch (_: SecurityException) { /* System cache eviction can retry. */ }
    }

    private fun manager(call: PluginCall, namespace: String, fileBacked: Boolean = false): ManualBackupPasswordManager {
        val policy = call.getObject("passwordPolicy") ?: JSObject()
        return ManualBackupPasswordManager(context, ManualBackupPasswordConfig(
            datasetNamespace = namespace,
            maxStoredBytes = limit(call, "maximumBytes", fileBacked),
            maxDecodedBytes = limit(call, "maxDecodedBackupBytes", fileBacked),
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
        ).withEncryptedRestoreRequired(captureAuthorization(call, namespace).requireEncryptedRestore))
    }

    private fun limit(call: PluginCall, name: String, fileBacked: Boolean = false): Long = call.data.optLong(name, MAX_BYTES)
        .takeIf { it in 1..(if (fileBacked) FILE_MAX_BYTES else MAX_BYTES) } ?: fail("TOO_LARGE")

    private suspend fun readBridgeBytes(call: PluginCall, field: String): ByteArray = withContext(Dispatchers.IO) {
        val encoded = call.getString("bytes") ?: fail("INVALID_BACKUP")
        val limit = limit(call, field)
        if (encoded.length > ((limit + 2) / 3) * 4) fail("TOO_LARGE")
        checkLegacyHeap(encoded.length.toLong() / 4 * 3)
        val bytes = try { Base64.decode(encoded, Base64.NO_WRAP) } catch (_: IllegalArgumentException) { fail("INVALID_BACKUP") }
        if (bytes.size > limit) { bytes.fill(0); fail("TOO_LARGE") }
        bytes
    }

    private suspend fun encodeBridgeBytes(bytes: ByteArray) = withContext(Dispatchers.IO) {
        checkLegacyHeap(bytes.size.toLong())
        Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    private fun checkLegacyHeap(bytes: Long) {
        val runtime = Runtime.getRuntime()
        val available = runtime.maxMemory() - (runtime.totalMemory() - runtime.freeMemory())
        // The old bridge retains the argument, codec buffers and the reply concurrently.
        // Device headroom varies with the host. This only rejects clearly risky transfers.
        if (bytes >= 8L * 1024 * 1024 && bytes * 4 > available) fail("TOO_LARGE")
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
        captureAuthorization(call, namespace)
        return token
    }

    private fun captureAuthorization(call: PluginCall, namespace: String): Authorization {
        val token = call.getString("authorization") ?: fail("PERMISSION")
        val access = authorizations[token]?.takeIf { it.namespace == namespace } ?: fail("PERMISSION")
        authorize(namespace, access.generation)
        access.native?.requireCurrent()
        return access
    }

    private fun guarded(call: PluginCall, bound: Boolean = true, onFinish: () -> Unit = {},
        canDeliver: () -> Boolean = { true }, action: suspend (String) -> Unit) {
        scope.launch {
            try {
                val namespace = call.getString("namespace") ?: fail("PERMISSION")
                if (bound) authorizeRequest(call, namespace)
                action(namespace)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: BackupFailure) {
                if (canDeliver()) call.reject("Manual backup failed", error.code)
            } catch (_: BackupAuthorizationRevoked) {
                if (canDeliver()) call.reject("Manual backup access expired", "PERMISSION")
            } catch (_: SecurityException) {
                if (canDeliver()) call.reject("Manual backup document access denied", "DOCUMENT_PERMISSION")
            } catch (_: FileNotFoundException) {
                if (canDeliver()) call.reject("Manual backup file missing", "FILE_MISSING")
            } catch (_: IOException) {
                if (canDeliver()) call.reject("Manual backup file unavailable", "STORAGE")
            } catch (_: android.content.ActivityNotFoundException) {
                if (canDeliver()) call.reject("Manual backup destination unavailable", "STORAGE")
            } catch (_: IllegalArgumentException) {
                if (canDeliver()) call.reject("Invalid manual backup configuration", "CONFLICT")
            } finally {
                onFinish()
            }
        }
    }

    private fun <T> ManualBackupResult<T>.value(): T = when (this) {
        is ManualBackupResult.Success -> value
        is ManualBackupResult.Failure -> fail(error.name)
    }

    private fun ManualBackupFileResult.value(): PreparedManualBackup = when (this) {
        is ManualBackupFileResult.Success -> prepared
        is ManualBackupFileResult.Failure -> fail(error.name)
        is ManualBackupFileResult.PasswordPrompt -> fail(reason.name)
        ManualBackupFileResult.AuthorizationRevoked -> fail("PERMISSION")
    }

    private fun AuthorizedBackupPasswordResult.requireCommitted() = when (this) {
        AuthorizedBackupPasswordResult.Committed -> Unit
        AuthorizedBackupPasswordResult.AuthorizationRevoked -> fail("PERMISSION")
        is AuthorizedBackupPasswordResult.Failure -> fail(error.name)
    }

    override fun handleOnStop() {
        biometricPrompt?.cancel()
        retireProof(resetProof?.id, resetProof?.token)
        retireProof(submittingProof?.id, submittingProof?.token)
        super.handleOnStop()
    }

    override fun handleOnDestroy() {
        resetProof?.grant?.close()
        submittingProof?.grant?.close()
        resetProof = null
        documentRequest?.launcher?.unregister()
        documentRequest?.takeIf { it.lifecycle.detach() }
            ?.call?.reject("Manual document request interrupted", "CANCELLED")
        documentRequest = null
        val remainingPrepared = prepared.values.toList()
        val unusedSources = sources.values.filterNot { it.busy }.map { it.staged.file }
        val remainingDownloads = downloads.values.map { it.handle }
        sources.clear()
        downloads.clear()
        prepared.clear()
        authorizations.clear()
        scope.cancel()
        CoroutineScope(Dispatchers.IO).launch {
            scope.coroutineContext[Job]?.join()
            remainingPrepared.forEach(::closePrepared)
            unusedSources.forEach(::removeCache)
            remainingDownloads.forEach(::closeFile)
            if (workspace.isInitialized()) workspace.value.close()
        }
        super.handleOnDestroy()
    }

    private class BackupFailure(val code: String) : Exception()
    private fun fail(code: String): Nothing = throw BackupFailure(code)

    private companion object {
        const val MAX_BYTES = 64L * 1024 * 1024
        const val FILE_MAX_BYTES = 1024L * 1024 * 1024
    }
}
