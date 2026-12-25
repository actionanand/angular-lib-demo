# @ng-ar/dropbox-sync

Dropbox backup and restore for standalone Angular 22 applications. Use the same settings, backup history and restore panel in a browser or in a Capacitor Android app.

## Install

```sh
npm install @ng-ar/dropbox-sync@22.2.0 @lucide/angular@^1.91.0 @capacitor/core@^8
```

For an unpublished candidate, pass `./ng-ar-dropbox-sync-22.2.0.tgz` in place of the package name.

| Dependency | Version | Installation |
| --- | --- | --- |
| `@angular/core`, `@angular/common` | `^22.0.0` | Peers already provided by an Angular 22 app |
| `@lucide/angular`, `@capacitor/core` | `^1.91.0`, `^8.0.0` | Required peers, including browser builds |
| `tslib` | `^2.3.0` | Installed transitively |
| `@capacitor/android`, `@capacitor/cli` | 8.x | Android hosts only. Match the host’s Capacitor version |
| `io.github.actionanand.ar:dropbox-sync` | `1.5.0` | Resolved by the Android plugin from Maven Central |

## Browser quick start

Create a scoped Dropbox **App Folder** app. Enable `account_info.read`, `files.metadata.read`, `files.content.read` and `files.content.write`. Register the exact secure redirect URL for the route hosting the panel. Use the public App Key and keep App Secrets out of browser and mobile assets.

```ts
provideDropboxSync({
  appName: 'Notes', appKey, namespace: 'notes', directory: '/notes', prefix: 'Notes',
  redirectUri: 'https://example.org/settings', adapter: notesAdapter,
});
```

Register the providers at bootstrap or on a route. Import `DropboxSyncPanel` in a standalone component and render `<ng-ar-dropbox-sync />`. The adapter exports a consistent snapshot and stable fingerprint, validates restore data, and enforces the expected revision inside its restore transaction. Read-only adapters return `canReplace: false` and `canMerge: false`.

## Capacitor Android quick start

```ts
provideNativeDropboxSync({
  nativeOnly: true, appName: 'Notes', appKey, namespace: 'notes', directory: '/notes', prefix: 'Notes',
});
```

Initialize the matching Maven `DropboxSync` facade in `Application.onCreate` with your native adapter. Register it using `DropboxSyncApplication` or delegate `DropboxSyncHost` to `DropboxSyncRegistry`. Use the same App Key, namespace, directory, file naming, protection, compression and configured limits on both sides. Set the Android callback placeholder to `db-<app-key>` and Capacitor `loggingBehavior` to `none`. Run `npx cap sync android` after installing or upgrading the package.

The Android runtime minimum is API 26. Use a WebView supported by Angular 22. The reference build uses compile SDK 36, AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20 and JVM bytecode 17. The packaged plugin does not include Compose. [Maven installation](https://github.com/actionanand/ar-dropbox-sync/blob/1.5.0/documentation/INSTALLATION.md)

## Common configuration

`appName`, `namespace`, `directory` and `prefix` are required. A live provider requires a public `appKey`. Browser OAuth requires `redirectUri`. Use `provideDropboxSync` with a real adapter when serving both runtimes, or `provideNativeDropboxSync` when the Android host owns the dataset.

| Option | Type | Default | Platforms | Supported values and behavior |
| --- | --- | --- | --- | --- |
| `extension` | string | `ards` | Both | Alphanumeric extension. Keep the existing extension on upgrade |
| `enabled` | boolean | `true` | Both | Allows Dropbox operations |
| `compressionEnabled` | boolean | **`true`** | Both | Compresses before optional encryption. Explicit `false` preserves uncompressed writes. Both modes read legacy raw, ARGZ and ARDS v1–v3 |
| `passwordProtection` | boolean | `false` | Both | Requires the backup password workflow |
| `passwordPolicy` | object | Minimum 12 characters and weak-password screening | Browser | Optional length and character rules. Android uses the host’s Maven policy |
| `maximumBytes` | integer | Browser 64 MiB, Android host default | Both | Stored-byte limit, independent of the decoded cap |
| `maxDecodedBackupBytes` | integer | Browser 64 MiB, Android host default | Both | Decoded application-payload limit. WebView staging retains its 64 MiB ceiling |
| `initialSchedule` | `SyncSchedule` | Manual | Both | Off, manual, daily or weekly, local time and ISO weekday. Browser supports `connected`; Android also supports `metered`, `unmetered` and `wifi` |
| `showAndroidSizeSettings`, `showAndroidRetentionSettings` | boolean | `false` | Android | Expose preferences only when the corresponding native host policy allows edits |
| `retentionCount`, `retentionScope` | integer, string | Host defaults | Android | Optional retention with `owned-only` or explicit `managed-directory` scope |
| `theme` | string | `host` | Both | `host`, `system`, `light`, `dark`. Use `hostTheme` or component `themeMode` to adapt it |

An optional configuration example, host authorization, notification options and upgrade steps are in the [integration guide](https://github.com/actionanand/angular-lib-demo/blob/feature/dropbox-sync-background-transfers/documentation/DROPBOX-SYNC-BACKGROUND-TRANSFERS.md).

| Feature | Browser | Android |
| --- | --- | --- |
| Backup | Append-only, bounded in-memory preparation | Maven file or byte-array adapter. Use a file adapter for large datasets |
| Scheduling | Foreground while the authorized page is available | Native WorkManager, with the configured validated-network policy |
| Progress and cancellation | In-page. A closed tab ends the session | Reattach to an exact native operation ID. Notification visibility depends on Android settings |
| Restore | Explicit confirmation and host transaction | Explicit confirmation. Detached restore requires native host opt-in and a transaction-time authorization check |
| Retention and forgotten-password reset | Unavailable | Optional in eligible host registrations |
| Offline manual backups | Host-owned workflow | Optional host integration using Maven’s separate manual-backup API |

See [native operations](https://github.com/actionanand/ar-dropbox-sync/blob/1.5.0/documentation/BACKGROUND-OPERATIONS.md), [file adapters](https://github.com/actionanand/ar-dropbox-sync/blob/1.5.0/documentation/FILE-BACKUPS.md) and [offline manual backups](https://github.com/actionanand/ar-dropbox-sync/blob/1.5.0/documentation/MANUAL-BACKUPS.md).
