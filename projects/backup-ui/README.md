# @ng-ar/backup-ui

Standalone Backup & Restore panels for Angular 22 and Capacitor Android. The
suite combines offline file backup with the existing Dropbox panel. Each part
can also be used independently.

```sh
npm install @ng-ar/backup-ui @capacitor/core@^8 @lucide/angular@^1.91.0
```

Angular core and common `^22.0.0` are peers. Manual Backup, Dropbox Sync and
Backup Core install transitively. Use the Angular app's normal zoneless or
Zone.js configuration.

```ts
import { BackupRestorePanel, provideBackup } from '@ng-ar/backup-ui';
import { notesAdapter } from './notes-adapter';

export const providers = provideBackup({
  appName: 'Notes', namespace: 'notes', prefix: 'Notes', extension: 'bknotes', adapter: notesAdapter,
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

| Property | Type | Required | Default | Purpose |
| --- | --- | --- | --- | --- |
| `appName` | string | Yes | — | Application display name |
| `adapter` | `BackupDataAdapter` | Yes | — | Host dataset shared by both backup paths |
| `namespace`, `prefix`, `extension` | string | No | Engine defaults `backup`, `Backup`, `ards` | Shared identifiers and filenames. Values in `manual` or `dropbox` override them |
| `manual` | options or `false` | No | Enabled | Manual backup settings and explicit opt-out |
| `dropbox` | Dropbox configuration | No | Omitted | Show Dropbox when configured |
| `theme` | `host`, `system`, `light`, `dark` | No | `host` | Default Dropbox theme |
| `initialHostAccess` | boolean | No | `true` | Initial access for both engines before any component mounts |
| `language`, `fallbackLanguage` | panel inputs | No | `en` | English, Tamil and Sanskrit |
| `themeMode` | panel input | No | Inherit | Panel-level theme override |
| `manualTranslations`, `dropboxTranslations` | partial dictionaries | No | Empty | Override localized strings |

Manual backups are password-protected and compressed by default. Manual and
Dropbox passwords have separate lifecycles. Save confirms a completed write
where the API reports one. Browser download and share handoff have their own
statuses. Browser background work depends on the browser keeping its tab alive.

On Android, use API 26 or later with an Angular-supported WebView and Capacitor
8. Register both native authorization boundaries where applicable. Add
`@ng-ar/manual-backup` and `@ng-ar/dropbox-sync` to the Capacitor
`includePlugins` allowlist alongside your other plugins if the packages only
appear transitively. Keep `loggingBehavior: 'none'` and run `npx cap sync android`.
Dropbox requires its native dataset adapter for operations that run without a
WebView. The native engines use Maven 1.5.0. Native iOS is unsupported.
[Capacitor configuration](https://capacitorjs.com/docs/v8/config)

Existing imports of `DropboxSyncPanel` from `@ng-ar/dropbox-sync` continue to
work. For headless cloud use, import `DropboxSyncService` and its providers
from `@ng-ar/dropbox-sync/headless`. See the
[backup suite guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md).
