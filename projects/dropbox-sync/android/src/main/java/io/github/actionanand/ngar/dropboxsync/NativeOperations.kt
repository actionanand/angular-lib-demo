package io.github.actionanand.ngar.dropboxsync

import com.actionanand.ar.dropboxsync.BackupOperationHandle
import com.actionanand.ar.dropboxsync.DropboxSync
import com.actionanand.ar.dropboxsync.SyncResult
import com.getcapacitor.JSObject
import org.json.JSONObject
import java.util.WeakHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

internal class NativeOperationCancelled : Exception()

/** Presentation state only. The facade owns execution and remaining wait time. */
internal object OperationPresentation {
    private val handled = WeakHashMap<DropboxSync<*>, String>()

    @Synchronized fun hasMinimized(sync: DropboxSync<*>, id: String): Boolean = handled[sync] == id

    @Synchronized fun rememberMinimized(sync: DropboxSync<*>, id: String) {
        handled[sync] = id
    }
}

/** Wait only for the typed result. Cancellation of this waiter does not cancel the facade operation. */
internal suspend fun <T> SyncResult<BackupOperationHandle<T>>.awaitOperation(onStart: (String) -> Unit = {}): SyncResult<T> =
    when (this) {
        is SyncResult.Success -> {
            onStart(value.id)
            try {
                value.await()
            } catch (_: CancellationException) {
                // The facade cancels the result for an interrupted operation. An Activity leaving
                // instead cancels this coroutine, so there is no WebView response to deliver.
                currentCoroutineContext().ensureActive()
                throw NativeOperationCancelled()
            }
        }
        is SyncResult.Failure -> this
    }

internal fun operationJson(sync: DropboxSync<*>): Any {
    val operation = sync.operationState.value ?: return JSONObject.NULL
    val transfer = operation.transfer
    return JSObject().put("platform", "android")
        .put("id", operation.id).put("type", operation.type.name)
        .put("status", operation.status.name).put("stage", operation.payloadStage?.name ?: operation.stage.name)
        .put("active", operation.active).put("background", operation.background)
        .put("canCancel", operation.canCancel).put("minimized", operation.minimized)
        .put("bytes", transfer?.bytesTransferred ?: JSONObject.NULL)
        .put("total", transfer?.totalBytes ?: JSONObject.NULL)
        .put("error", operation.error?.name ?: JSONObject.NULL)
        .put("retryAfterMillis", operation.retryAfterMillis ?: JSONObject.NULL)
        .put("remainingForegroundWaitMillis", sync.remainingForegroundWaitMillis(operation.id) ?: JSONObject.NULL)
}

internal fun restoreReportJson(report: com.actionanand.ar.dropboxsync.RestoreReport): JSObject =
    JSObject().put("changed", report.changed).put("summary", report.summary)
        .put("localChangesPending", report.localChangesPending)
        .put("syncBaselineRecorded", report.syncBaselineRecorded ?: JSONObject.NULL)
