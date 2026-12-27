# Backup UI suite with Maven 1.6.0

Both Capacitor bridges resolve `io.github.actionanand.ar:dropbox-sync:1.6.0`
from Maven Central. All four npm packages use 22.3.1, and the combined provider
still installs the three engines transitively. Android uses the released Kotlin implementation for file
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

The manual bridge keeps private staging in a per-instance workspace with a
process-held file lock. Scanning skips workspaces already owned by the same
process before opening any lock file. Startup removes abandoned leases and old unambiguous
stage and selection files from pre-lease installs. It leaves other application
files, selected documents, active workspaces and prior share grants untouched.
WebView destruction drains admitted operations before releasing the lease. A
completed share copy stays in the existing private cache/FileProvider flow until
Android evicts it. Maven continues to own its temporary file handles.

Decoded data reaches the existing adapter through bounded transfers into a
`Blob`. Existing adapters that materialize the Blob still need enough WebView
memory for their payload. Use the app's own schema migration and guarded
transaction. Budget cache space for simultaneous source, verified output
and Maven scratch data. A selected provider snapshot stays private for a
historical-password retry. The password itself stays scoped to the attempt.

The legacy Android bridge can reject a known large Base64 allocation with a
typed size error when there is clearly insufficient Java heap. The configured
byte limits are still 64 MiB at most. The check cannot predict Chromium memory
use or the peak from expanding a compressed legacy envelope. CI exercises an
ordinary legacy backup and restore. The near-ceiling legacy stress probe is
separate and reports an actual out-of-memory failure when one occurs.

Biometric recovery is hidden on web and without native policy registration.
A disabled preference or unavailable strong authentication disables the
option. The native prompt grants one expiring capability. Manual recovery
uses the same manager instance that issued the grant. Dropbox additionally
requires the same verified account and reset review. A proof can expire or
be invalidated by backgrounding, dismissal, revocation or preference changes.
Dropbox still requires explicit confirmation of the destructive file review.
A reset already accepted at the durable journal boundary uses the existing
recovery flow.

## CardNest trial migration

1. Create an isolated checkout with a test application ID and dedicated Dropbox
   App Folder registration. Install `@ng-ar/backup-ui@22.3.1` as the suite's only
   direct dependency. For unpublished candidates, configure the four archives
   in an isolated registry. The [packed consumer check](BACKUP-UI-SUITE-VALIDATION.md)
   exercises this dependency graph.
2. Wrap a consistent snapshot of the existing SQLite export in a `Blob`. Keep
   CardNest's schema validation and revision checking in the host adapter. Apply
   replacement inside the database transaction and verify receipts before commit.
   Keep the established CardNest encrypted import available through the legacy
   decoder or existing import route. Those backups use a different wire format.
3. Supply the existing Dropbox app registration, namespace, remote directory,
   schedule and compression preference. Keep native Dropbox registry ownership
   and the existing approved reset policy. Enable `manual: { nativeFiles: {} }`
   for Android document transfers.
4. Adapt the existing secure preference to `BiometricResetPolicy.updateEnabled`.
   Use coordinated native authorization for both engines. Keep their credentials
   scoped separately, and forward host locking to the native coordinators and
   Angular suite. Verify that a password change in one panel leaves the other's
   previous password usable.
5. Synchronize Capacitor and validate web and Android with synthetic transactions
   and JPEG receipts. Check legacy imports, schema and attachment integrity,
   preferences, cancellation, reload and cold restart. Separately repeat the
   scenarios on an authorized production-signed install before rollout.

### Physical-device checklist

Use a dedicated test handset or Android user profile. Check the device and
active WebView before installing any test APK.

```sh
adb devices -l
adb shell getprop ro.build.version.sdk
adb shell dumpsys webviewupdate
```

From the suite checkout, verify and install the isolated debug build.

```sh
cd dist/backup-maven160/release/cardnest-validation
sha256sum -c SHA256SUMS
adb install cardnest-backup-validation-22.3.0.apk
adb shell am start -n com.actionanand.cardnest.app.backupvalidation/com.actionanand.cardnest.app.MainActivity
```

The Android package is `com.actionanand.cardnest.app.backupvalidation`. It
uses a separate app database, has no SMS permissions, and leaves Dropbox
disabled. The test build uses a disposable Android debug certificate. It
is suitable for testing the native manual path and the existing CardNest
SQLite adapter with synthetic data.

Use synthetic wallets, transactions and a generated JPEG receipt. With the
CardNest Backup Validation build, open **Settings → Backup & data → Backup
Suite (test)** and confirm the synthetic-data checkbox. Start with password
protection and compression enabled, save to a dedicated test folder through
Android's file picker, change a synthetic transaction, and restore the saved
copy. Verify the restored transaction and receipt and confirm the app still
requires a fresh review before replacement. Repeat with compression disabled in
the host configuration if testing that option. Try cancelling the picker and
force-stopping the isolated app during a large preparation. Relaunch and
confirm that stale operations do not complete and new preparations succeed.

For Manual Backup biometrics, enroll a fingerprint in Android Settings, set
the CardNest test PIN, and turn on biometric unlock in the app. Use the native
backup reset prompt. Test a nonmatching finger, dismissal, app backgrounding,
and successful authentication. For expiry, leave the new-password dialog open
in the foreground for at least 65 seconds after authentication. A submission
must fail. Prepare another backup and verify it opens with the original saved
password. A fresh prompt must allow a new reset. Repeat expiry and explicit destructive
consent on the dedicated Dropbox test registration and managed directory.
Check that expired Dropbox authorization leaves the existing files and reset
journal untouched. Physical Dropbox testing requires its own enabled test host.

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
