# Dropbox Sync 22.2 integration

## Upgrade from 22.1

1. Install the reviewed tarball and run `npx cap sync android` for Android hosts. Keep Angular 22, Lucide 1.91 or later in 1.x, and Capacitor 8 peers.
2. Compression defaults to on. Set `compressionEnabled: false` in both Angular and native configuration to keep prior write behavior. Existing files and logical fingerprint semantics remain compatible.
3. Keep your existing adapter, namespace, file names and transaction guards. Fully native hosts can replace `provideDropboxSync` with `provideNativeDropboxSync` and omit the JavaScript adapter. A combined browser/Android app can continue using `provideDropboxSync`.
4. Build with a Kotlin compiler that accepts 2.4 metadata. The reference host uses AGP 9.3.1 and Gradle 9.5.0 without a Kotlin metadata bypass. Android API 26 is the native minimum. An API 24 deployment requires a separate migration decision.

## Optional configuration

```ts
provideDropboxSync({
  appName: 'Notes', appKey, redirectUri, namespace: 'notes', directory: '/notes',
  prefix: 'Notes', extension: 'ards', enabled: true, adapter: notesAdapter,
  passwordProtection: true, compressionEnabled: true,
  maximumBytes: 16 * 1024 * 1024, maxDecodedBackupBytes: 32 * 1024 * 1024,
  initialSchedule: { frequency: 'weekly', time: '04:00', weekday: 1, network: 'connected' },
  theme: 'host', hostTheme: () => 'system',
});
```

Password rules for browser creation are optional `minimumLength`, `maximumLength`, `requireUppercase`, `requireLowercase`, `requireNumber`, `requireSpecialCharacter`, `rejectWeakPasswords` and `weakTerms`. Character rules are off by default and common weak terms are screened by default. The Angular panel accepts English, Tamil and Sanskrit and allows host translations and color variables. Android-specific size and retention controls require both the Angular flags and host policy.

## Native host authority and ownership

The following belongs in Android application initialization. The JavaScript session ID is a bridge routing guard. Native authorization and the host's transaction establish access to the database.

```kotlin
sync.configureOperations(BackupOperationOptions(
    foregroundWaitMillis = 60_000L,
    notifyOnCompletion = true,
    notifyOnFailure = true,
    notificationIcon = R.drawable.ic_backup,
    allowBackgroundRestore = false,
    isAuthorized = { databaseAccess.isAuthorizedForBackup() },
    manageNotificationPermission = false,
))
dropboxRegistry.register(sync, allowRestore = true)
```

The host check must be thread-safe and independent of the Activity or WebView. To opt into detached restoration, set `allowBackgroundRestore = true` only after the native adapter can enforce the current authorization and the local revision inside its transaction. Otherwise the confirmed restore uses the foreground facade. On real lock, logout or dataset replacement, revoke native access and call `interruptBackgroundOperation()` or `DropboxSyncRegistry.revokeDropboxAccess`. Separately call Angular `setHostAccess(false)`. Ordinary navigation or Activity destruction detaches the UI without revoking native work.

The facade owns execution and operation IDs. `activeOperation()` exposes current state and `cancelOperation(id)` targets the selected operation. The JavaScript waiter still receives the original typed result when present. On reattachment, the current visible session can consume an unconsumed native restore report once. A restore preview whose waiter was lost requires a fresh review before applying data. Process death drops in-memory IDs and tickets. Maven owns the existing persistent recovery workflow.

Use `unconsumedRestoreOperationIds()` to surface detached restore results on the reattached screen. Call `consumeNativeRestoreReport(id)` when the current UI opens that result. Bridge promise resolution leaves the report available for acknowledgement. Cancellation of a local waiter or destruction of an Angular route leaves a submitted native operation under Maven ownership. A retained scheduled retry in `WAITING_FOR_NETWORK` owns the engine while `canCancel` remains true. Schedule changes let Maven retire that wait. A completed manual network failure has no such ownership.

On an offline cold start, a saved session is unverified and exposes no account details. Once Maven recovers verification, the bridge lists history once as soon as the policy permits it. An empty listing becomes authoritative only after the read completes. Connection recovery performs read-only work. A local schedule change or disconnect can run without network verification when the host authorizes it. Maven clears a disconnected local binding before attempting provider token revocation.

## Notifications and timing

| Maven option | Type | Default | Behavior |
| --- | --- | --- | --- |
| `foregroundWaitMillis` | nullable Long | 60,000 | Automatic dialog minimization. `null` disables and zero minimizes immediately when eligible |
| `notifyOnCompletion`, `notifyOnFailure` | Boolean | true | Native terminal notifications |
| `notificationIcon` | drawable resource ID | 0 | Host resource or Maven fallback icon |
| `manageNotificationPermission` | Boolean | false | Enables in-app permission controls. Leave false when another feature owns notification permission |
| `notificationPermissionTitle`, `notificationPermissionDescription` | nullable String | null | Optional host-localized explanation |

The Android settings tab and custom host calls to `androidNotifications('status')` can display permission availability. The panel offers a user-initiated request or system settings after explicit minimization when opted in. The native notification channel and Android app permission both affect visibility. API 26–32 uses system settings without a runtime prompt. A denied notification permission does not pause an operation. Permission prompts are initiated by the UI and never by the worker.

## Storage and recovery

The browser and JavaScript staging path remain bounded. Use Maven’s `FileBackupDataAdapter` or `PreparedSnapshotStore` from Android for file-backed source and restore. Keep staged paths private and use the correct Long sizes on Android. Maven selects normal upload up to 128 MiB of prepared stored data and its resumable path above 128 MiB with 8 MiB chunks. A compressed file may be below the threshold even if its decoded payload is larger. Maven keeps prepared bytes and checks ambiguous remote commits before retry. Download progress reflects actual bytes; this integration provides no download offset recovery guarantee.

Maven owns validated connectivity, policy enforcement and provider backoff. A saved unverified connection waits for verification without initiating an upload. The browser uses its visible-page schedule and cannot enforce Android network types or continue after closure.

For `PreparedSnapshotStore`, mark the next source revision dirty before the host commits its write. Reconcile the durable revision during application initialization before scheduled workers may use staged data. Reuse the same logical fingerprint across compression and protection changes. After a prepared snapshot becomes stale, stage the new durable revision or supply a native file adapter. Check the expected revision and current native authorization inside the same transaction that applies the restore.

Use HTTPS and Web Locks for browser account authorization and journal serialization. The browser transport scopes its credentials and journal to the provider account and configured namespace. Passwords for historical revisions are used for the reviewed restore. Keep the provider directory, prefix, extension, and protection, limit and compression options in parity across platforms. App Secrets belong on a trusted server. Offline manual export and import have a separate credential and authorization lifecycle.

For isolated tests, `provideDropboxSync(config, transport, { memoryJournal: true })` accepts a `DropboxTransport` instance or factory and optionally an in-memory journal. Production callers normally omit both testing arguments. Test transports must implement account and listing semantics explicitly. `runAndroidBackup(force)` exposes the Maven typed backup outcome to headless UI code in an Angular Android host. WorkManager and headless Android hosts use the native facade directly.

For offline export and import, integrate Maven’s `ManualBackupPasswordManager` in native host UI. Keep that vault separate from Dropbox and preserve the host data format. The host owns document picker grants and transactional validation. [Manual backup API](https://github.com/actionanand/ar-dropbox-sync/blob/1.5.0/documentation/MANUAL-BACKUPS.md)

## Authorized release validation

Use a dedicated scoped Dropbox test application and approved test account with a unique managed directory and exact web/native redirect registrations. Use synthetic datasets for both directions. Test offline verification, provider backoff, close and reopen during transfer, cancellation, permission grant and denial, and both sides of the restore transaction boundary. Use a genuinely above-threshold stored file for resumable-session validation. Hosted CI and live provider evidence are required before publication.

## Maintainer review

Run the build and package checks with Linux Node in an isolated checkout. Audit production dependencies and verify the tarball before testing it in clean consumers. Keep generated archives and checksums outside the Git commit.

```sh
npm ci
npm run validate
npm audit --omit=dev
npm run pack:libs -- dropbox-sync
(cd dist && sha256sum ng-ar-dropbox-sync-22.2.0.tgz > ng-ar-dropbox-sync-22.2.0.tgz.sha256)
(cd dist && sha256sum -c ng-ar-dropbox-sync-22.2.0.tgz.sha256)
git diff --check
```
