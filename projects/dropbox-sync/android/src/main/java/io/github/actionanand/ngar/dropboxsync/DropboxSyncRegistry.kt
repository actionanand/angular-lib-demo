package io.github.actionanand.ngar.dropboxsync

import android.app.Application
import com.actionanand.ar.dropboxsync.DropboxSync
import com.actionanand.ar.dropboxsync.PreparedSnapshotStore
import java.util.concurrent.ConcurrentHashMap

/** Process-scoped registry for facades initialized by the host in Application.onCreate. */
class DropboxSyncRegistry : DropboxSyncHost {
    private data class Registered(
        val sync: DropboxSync<*>, val store: PreparedSnapshotStore?,
        val allowRestore: Boolean, val allowPasswordReset: Boolean,
    )
    private val entries = ConcurrentHashMap<String, Registered>()

    fun register(sync: DropboxSync<*>, preparedStore: PreparedSnapshotStore? = null,
        allowRestore: Boolean = false, allowPasswordReset: Boolean = false) {
        val namespace = sync.config.storageNamespace
        val entry = Registered(sync, preparedStore, allowRestore, allowPasswordReset)
        check(entries.putIfAbsent(namespace, entry) == null) { "Dropbox namespace is already registered" }
    }

    override fun dropboxSync(namespace: String): DropboxSync<*>? = entries[namespace]?.sync
    override fun preparedDropboxSnapshots(namespace: String): PreparedSnapshotStore? = entries[namespace]?.store
    override fun allowsDropboxRestore(namespace: String): Boolean = entries[namespace]?.allowRestore == true
    override fun allowsDropboxPasswordReset(namespace: String): Boolean = entries[namespace]?.allowPasswordReset == true

    /** Call after revoking the host's thread-safe authorization, even without an Activity. */
    fun revokeDropboxAccess(namespace: String) {
        entries[namespace]?.sync?.interruptBackgroundOperation()
    }
}

/** Convenience base class. Hosts with a different base can delegate DropboxSyncHost to a registry. */
abstract class DropboxSyncApplication : Application(), DropboxSyncHost {
    protected val dropboxRegistry = DropboxSyncRegistry()

    final override fun dropboxSync(namespace: String): DropboxSync<*>? = dropboxRegistry.dropboxSync(namespace)
    final override fun preparedDropboxSnapshots(namespace: String): PreparedSnapshotStore? =
        dropboxRegistry.preparedDropboxSnapshots(namespace)
    final override fun allowsDropboxRestore(namespace: String): Boolean = dropboxRegistry.allowsDropboxRestore(namespace)
    final override fun allowsDropboxPasswordReset(namespace: String): Boolean =
        dropboxRegistry.allowsDropboxPasswordReset(namespace)
}
