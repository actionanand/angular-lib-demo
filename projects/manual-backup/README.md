# @ng-ar/manual-backup

Headless offline backup and restore for Angular 22 browsers and Capacitor Android.
The library prepares one file for repeated save or share attempts and uses a
review ticket for explicit transactional restore. It works without a Dropbox
account or App Key.

```sh
npm install @ng-ar/manual-backup@22.3.0 @capacitor/core@^8
```

Angular `^22.0.0` core and common are peers. `@ng-ar/backup-core@22.3.0` installs as a
dependency. Install `@ng-ar/backup-ui` if you need the ready-made panel.

```ts
import { provideManualBackup } from '@ng-ar/manual-backup';
import { adapter } from './backup-adapter';

export const backupProviders = provideManualBackup({
  appName: 'Notes', namespace: 'notes', adapter,
});
```

| Property | Type | Required | Default | Supported values | Purpose |
| --- | --- | --- | --- | --- | --- |
| `appName`, `namespace` | string | Yes | — | Display name and stable namespace | Name the application and dataset |
| `adapter` | `BackupDataAdapter` | Yes | — | Host adapter | Snapshot, validation and revision-guarded restore |
| `prefix`, `extension` | string | No | `Backup`, `ards` | Safe filename parts | Set output naming |
| `filename` | `(date: Date) => string` | No | Timestamped filename | Safe filename | Override output naming |
| `passwordProtection`, `compressionEnabled` | boolean | No | `true`, `true` | `true`, `false` | Control future writes |
| `passwordPolicy` | `BackupPasswordPolicy` | No | 12–1024 characters and weak-term checking | Length and optional character rules | Set password requirements |
| `maximumBytes`, `maxDecodedBackupBytes` | positive integer | No | 64 MiB each | 1 byte through 64 MiB | Bound stored and decoded bytes in the browser and legacy Android transport |
| `nativeFiles` | `{ maximumBytes?: number; maxDecodedBackupBytes?: number }` | No | Omitted | 256 MiB each when enabled, configurable through 1 GiB | Enable the Android file API with separate stored and decoded limits |
| `legacyExtensions`, `legacyDecode` | string array, decoder callback | No | Omitted | Host-supported formats | Recognize and validate legacy files |
| `saveEnabled`, `shareEnabled` | boolean | No | `true`, `true` | `true`, `false` | Enable supported save and share actions |
| `datasetBusy` | `() => boolean` | No | Omitted | Host callback | Coordinate ownership with another backup engine |

`prepare()` returns an operation-owned file ID. Reuse it for `save(id)` and
`share(id)`. `preview(file)` validates the decoded data and returns a review ID.
Apply an allowed mode with `restore(id, mode, true)`. A historical password is
used only for the selected file via `retryPreview(password)`. Password reset
affects future writes. Browser passwords stay in the service session.

Android requires API 26, a supported WebView, Capacitor 8 and the published
`io.github.actionanand.ar:dropbox-sync:1.6.0`. Implement `CoordinatedManualBackupHost`
to supply the original token from one `BackupAuthorizationCoordinator` per dataset.
Revoke it at the native host lock or dataset replacement boundary. Applications
using `ManualBackupHost` alone retain generation checks and legacy credential
commit behavior. Set Capacitor `loggingBehavior` to `none` and run
`npx cap sync android`. The plugin uses the Maven Keystore-backed manual vault,
Android document intents and a private file provider. Native iOS is unsupported.

```kt
class NotesApplication : Application(), CoordinatedManualBackupHost {
    override fun manualBackupAccessGeneration(namespace: String): String? =
        if (namespace == "notes") notesAuthorization.activeGeneration() else null

    override fun manualBackupAuthorization(namespace: String): BackupAuthorization? =
        if (namespace == "notes") notesAuthorization.activeToken() else null
}
```

Register the application in `AndroidManifest.xml`. In this example,
`notesAuthorization` is your existing authorization state. It returns a new
generation and token after unlock and `null` while locked. Implement
`ManualBackupBiometricHost` to return an optional Maven `BiometricResetPolicy`.
Forward the existing app preference via `updateEnabled()`. Web and unconfigured
Android hosts hide biometric recovery. The grant stays in native memory.

Use `nativeFiles: {}` to opt into the new Android transport. It transfers
192 KiB binary chunks across the bridge and stages private files for Maven.
Legacy ARDS v1 restores retain their separate 64 MiB stored limit. Leave room
for the source, verified output and codec scratch files. The existing host
adapter still receives a `Blob` for preview and apply and may materialize it.
Android reclaims abandoned private staging when the bridge starts. An admitted
document write can finish while its WebView shuts down. Android-managed cache
retains copies already handed to the system share sheet for reading by recipients.

The legacy Android byte transport can return a size error below the configured
limit when available Java heap is too low for a measured large bridge allocation.
The check cannot predict allocations inside Chromium or compressed legacy decoding.

See the [backup suite guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md).

On Android, await `whenAuthorizationReady()` before starting native work. Use
`authorizationStatus()` and `retryNativeAuthorization()` to handle a failed or
denied binding. Retry checks the current native authorization again.

`saveProgress()` reports native write stages. Await `cancelOperation(id)` for
acceptance. A cancelled provider read cannot yield a restore ticket, though a
provider may keep its read blocked until it returns. An admitted write can
finish after the WebView is destroyed. Successful save means the output stream
closed successfully. Share means the system share sheet opened.
