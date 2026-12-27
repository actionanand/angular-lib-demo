# Backup UI suite with Maven 1.6.0

Both Capacitor bridges resolve `io.github.actionanand.ar:dropbox-sync:1.6.0`
from Maven Central. The four npm packages and the combined provider structure
are unchanged. Android uses the released Kotlin implementation for file
encoding, decoding, the credential commit and biometric authentication.

## Migrating an Android host

Keep your existing Angular adapter and native Dropbox adapter. Add
`manual: { nativeFiles: {} }` to `provideBackup` to select the manual file
transport on Android. In a standalone configuration, set `nativeFiles` on
`provideManualBackup`. The file transport uses separate stored and decoded
limits. Existing browser and Android byte-array clients can keep their current
configuration.

Represent the host's active authorization as one thread-safe snapshot per
namespace. Coordinate with the same native boundaries that already own the
dataset lock and replacement.

```kotlin
data class ActiveBackupAccess(val generation: String, val token: BackupAuthorization)

class NotesBackupAccess(biometricsEnabled: Boolean) {
    private val coordinator = BackupAuthorizationCoordinator()
    val biometricPolicy = BiometricResetPolicy(biometricsEnabled)

    @Volatile var active: ActiveBackupAccess? = null
        private set

    @Synchronized
    fun unlock() {
        active = ActiveBackupAccess(java.util.UUID.randomUUID().toString(), coordinator.authorize())
    }

    @Synchronized
    fun lockOrReplaceDataset() {
        coordinator.revoke()
        active = null
    }

    fun changeBiometricPreference(enabled: Boolean) {
        biometricPolicy.updateEnabled(enabled)
    }
}
```

Expose the active snapshot through the existing Android Application. For
`CoordinatedManualBackupHost`, return the generation and token in
`manualBackupAccessGeneration(namespace)` and
`manualBackupAuthorization(namespace)`. For optional manual biometrics, also
implement `ManualBackupBiometricHost` and return the host's persistent policy
instance from `manualBackupBiometricPolicy(namespace)`. For optional Dropbox
biometrics, implement `DropboxBiometricResetHost` and return the token and
policy for the authorized Dropbox dataset. Keep the existing Dropbox registration,
restore/reset permissions and native adapter.

Call the native lock method before notifying the Angular suite of host lock.
Retire the Angular authorization when replacing a dataset or WebView. Use the
new token when the replacement can access the store. Keep the coordinator's
critical section short. Perform the application's authorization and revision
checks in its restore transaction. Legacy hosts continue to use generation
checks and the unguarded compatibility overloads for credential mutations.

## Limits and lifecycle

| Transport | Stored limit | Decoded limit |
| --- | --- | --- |
| Browser and legacy manual byte-array transport | 64 MiB ceiling | 64 MiB ceiling |
| Opt-in Android manual file | 256 MiB default, 1 GiB ceiling | 256 MiB default, 1 GiB ceiling |
| Legacy ARDS v1 on Android file restore | 64 MiB stored ceiling | Configured decoded limit, subject to available heap |
| Native Dropbox streaming | Native adapter and Maven settings | Native adapter and Maven settings |

A completed, ordered source is the only input the bridge passes to
`encodeFile` or `decodeFileForRestore`. Chunks carry at most 192 KiB of
binary data. Offsets, cumulative sizes, namespace and captured authorization
are checked at the bridge. Maven's verified handle is owned by the original
plugin. The bridge borrows the file while saving or making a scoped read-only
share copy. Retire the source and unused handles on cancellation, dismissal
or revocation. A provider read can remain blocked until Android returns.
An admitted provider write can finish after the original WebView disappears.
A replacement WebView receives no replay.

Decoded data reaches the existing adapter through bounded transfers into a
`Blob`. Existing adapters that materialize the Blob still need enough WebView
memory for their payload. Use the app's own schema migration and guarded
transaction. Budget cache space for simultaneous source, verified output
and Maven scratch data. A selected provider snapshot stays private for a
historical-password retry. The password itself stays scoped to the attempt.

Biometric recovery is hidden on web and without native policy registration.
A disabled preference or unavailable strong authentication disables the
option. The native prompt grants one expiring capability. Manual recovery
uses the same manager instance that issued the grant. Dropbox additionally
requires the same verified account and reset review. A proof can expire or
be invalidated by backgrounding, dismissal, revocation or preference changes.
Dropbox still requires explicit confirmation of the destructive file review.
A reset already accepted at the durable journal boundary uses the existing
recovery flow.

## Published artifact identity

| Archive | SHA-256 |
| --- | --- |
| dropbox-sync-1.6.0.aar | edb770bb83f07617e7502425f8af413305f4991a925af27ba3c1d0cebb17f2f7 |
| sync-core-1.6.0.jar | 88d2884670f718c32980ff3548ab1a590a9eeb073ab549aabbb649f93612b67d |
| sync-crypto-1.6.0.jar | 3911dc784fb2b48b9fbc58464b11777eb2cb653b1d3cb7341afc357322065860 |

The fixture resolves and hashes the original external archives from each
classpath. The published [file API](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/FILE-MANUAL-BACKUPS.md)
and [biometric API](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/BIOMETRIC-RESET.md)
describe the native ownership contracts. See the [validation report](BACKUP-UI-SUITE-VALIDATION.md)
for executed coverage and release gates.
