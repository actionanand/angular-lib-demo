# @ng-ar/backup-ui

Standalone Backup & Restore panels for Angular 22 and Capacitor Android. The
suite combines offline file backup with the existing Dropbox panel. Each part
can also be used independently.

```sh
npm install @ng-ar/backup-ui@22.3.0 @capacitor/core@^8 @lucide/angular@^1.91.0
```

Angular core and common `^22.0.0` are peers. The Manual Backup, Dropbox Sync and
Backup Core 22.3.0 packages install transitively. Use the Angular app's normal zoneless or
Zone.js configuration.

```ts
import { BackupRestorePanel, provideBackup } from '@ng-ar/backup-ui';
import { notesAdapter } from './notes-adapter';

export const providers = provideBackup({
  appName: 'Notes', namespace: 'notes', prefix: 'Notes', extension: 'bknotes', adapter: notesAdapter,
  manual: { nativeFiles: {} },
  dropbox: {
    directory: '/notes-backups',
    appKey: '<public-app-key>', redirectUri: 'https://example.org/settings',
  },
});
```

Add the providers to app or route configuration. Import `BackupRestorePanel`
in a standalone component and render `<ng-ar-backup-restore />`.

Inject `BackupSuiteAccess` in the same provider scope and call
`setHostAccess(false)` when locking, changing the PIN, deleting all data or
replacing the dataset. Call `setHostAccess(true)` after the host approves the
current dataset access. Use a unique stable namespace for each dataset that
needs its own credentials. The host controls the corresponding native generation.
Set `initialHostAccess: false` to start a protected suite with both engines closed.

For manual-only use, omit `dropbox`. For Dropbox-only use, set `manual: false`
and provide `dropbox`. Standalone components are `ManualBackupPanel`
(`<ng-ar-manual-backup />`) and the existing `DropboxSyncPanel`
(`<ng-ar-dropbox-sync />`). Use the corresponding engine provider if you
mount one panel by itself.

The common adapter takes consistent snapshots and reports a stable fingerprint.
In `preview`, validate the decoded bytes and return a meaningful summary and
allowed restore modes. In `applyRestore`, compare the expected revision and
check current host authorization in the same transaction as the data write.

| Property | Type | Required | Default | Supported values | Purpose |
| --- | --- | --- | --- | --- | --- |
| `appName` | string | Yes | — | Display name | Name the application |
| `adapter` | `BackupDataAdapter` | Yes | — | Host adapter | Share one dataset between engines |
| `namespace`, `prefix`, `extension` | string | No | `backup`, `Backup`, `ards` | Safe namespace and filename parts | Inherit across engines unless overridden |
| `manual` | options or `false` | No | Enabled | [Manual configuration](https://github.com/actionanand/angular-lib-demo/tree/main/projects/manual-backup#ng-armanual-backup) | Configure or hide manual backup |
| `dropbox` | options | No | Omitted | [Dropbox configuration](https://github.com/actionanand/angular-lib-demo/tree/main/projects/dropbox-sync#configuration) | Configure and show Dropbox |
| `theme` | string | No | `host` | `host`, `system`, `light`, `dark` | Set the default theme |
| `initialHostAccess` | boolean | No | `true` | `true`, `false` | Set access before either engine starts |
| `language`, `fallbackLanguage` | panel inputs | No | `en` | `en`, `ta`, `sa` | Choose a supported language |
| `themeMode` | panel input | No | Inherit | Same as `theme` | Override the panel theme |
| `manualTranslations`, `dropboxTranslations` | partial dictionaries | No | Empty | Localized strings | Override individual labels |

Both engines compress by default. Manual backup password protection defaults
to `true` and Dropbox protection defaults to `false`. Each engine stores its
own credentials. Browser passwords are session-only. Android uses its
Keystore-backed vaults. Save confirms a completed write
where the API reports one. Browser download and share handoff have their own
statuses. Browser background work depends on the browser keeping its tab alive.

On Android, use API 26 or later with an Angular-supported WebView and Capacitor
8. Register both native authorization boundaries where applicable. Add
`@ng-ar/manual-backup` and `@ng-ar/dropbox-sync` to the Capacitor
`includePlugins` allowlist alongside your other plugins if the packages only
appear transitively. Keep `loggingBehavior: 'none'` and run `npx cap sync android`.
Dropbox requires its native dataset adapter for operations that run without a
WebView. The native engines use Maven 1.6.0. Native iOS is unsupported.
[Capacitor configuration](https://capacitorjs.com/docs/v8/config)

Browser and legacy manual transport cap stored and decoded bytes at 64 MiB.
`manual.nativeFiles` opts into separate Android file limits with bounded bridge
chunks. Native Dropbox file-backed transfers have independent settings and can
run outside the WebView. The native host can opt into biometric recovery using
its existing security preference. See the engine references for registration.

Existing imports of `DropboxSyncPanel` from `@ng-ar/dropbox-sync` continue to
work. For headless cloud use, import `DropboxSyncService` and its providers
from `@ng-ar/dropbox-sync/headless`. See the
[backup suite guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md).
