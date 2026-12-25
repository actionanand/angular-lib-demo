# @ng-ar/manual-backup

Headless offline backup and restore for Angular 22 browsers and Capacitor Android.
The library prepares one file for repeated save or share attempts and uses a
review ticket for explicit transactional restore. It works without a Dropbox
account or App Key.

```sh
npm install @ng-ar/manual-backup @capacitor/core@^8
```

Angular `^22.0.0` core and common are peers. `@ng-ar/backup-core` installs as a
dependency. Install `@ng-ar/backup-ui` if you need the ready-made panel.

```ts
import { provideManualBackup } from '@ng-ar/manual-backup';
import { adapter } from './backup-adapter';

export const backupProviders = provideManualBackup({
  appName: 'Notes', namespace: 'notes', adapter,
});
```

| Property | Type | Required | Default | Supported values and purpose |
| --- | --- | --- | --- | --- |
| `appName`, `namespace` | string | Yes | — | Application name and stable dataset identifier |
| `adapter` | `BackupDataAdapter` | Yes | — | Snapshot, validation and revision-guarded restore |
| `prefix`, `extension` | string | No | `Backup`, `ards` | Output file naming |
| `filename` | `(date: Date) => string` | No | Timestamped filename | Optional safe filename generator |
| `passwordProtection`, `compressionEnabled` | boolean | No | `true`, `true` | Controls future writes |
| `passwordPolicy` | `BackupPasswordPolicy` | No | 12–1024 characters and weak-term checking | Match the native policy on Android |
| `maximumBytes`, `maxDecodedBackupBytes` | positive integer | No | 64 MiB each | Stored and decoded limits for the browser and the current WebView staging path |
| `legacyExtensions`, `legacyDecode` | string array, decoder callback | No | Omitted | Host-specific legacy file recognition and validation |
| `saveEnabled`, `shareEnabled` | boolean | No | `true`, `true` | Enable local save and available file sharing |
| `datasetBusy` | `() => boolean` | No | Omitted | Optional ownership check alongside another backup engine |

`prepare()` returns an operation-owned file ID. Reuse it for `save(id)` and
`share(id)`. `preview(file)` validates the decoded data and returns a review ID.
Apply an allowed mode with `restore(id, mode, true)`. A historical password is
used only for the selected file via `retryPreview(password)`. Password reset
affects future writes. Browser passwords stay in the service session.

Android requires API 26, a supported WebView, Capacitor 8 and the published
`io.github.actionanand.ar:dropbox-sync:1.5.0`. Implement `ManualBackupHost` in
your Android `Application` to return the current access generation for the
dataset, or `null` on lock. Set Capacitor `loggingBehavior` to `none` and run
`npx cap sync android`. The plugin uses the Maven Keystore-backed manual vault,
Android document intents and a private file provider. Native iOS is unsupported.

See the [backup suite guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md).

On Android, await `whenAuthorizationReady()` after service creation or an
explicit host unlock before starting native work. The host must retire access
before opening a replacement dataset and return a fresh native generation on
every unlock or replacement. `saveProgress()` reports the dispatch stages.
Await `cancelOperation(id)` for acceptance. A provider write that has started
cannot be rolled back through this API.
