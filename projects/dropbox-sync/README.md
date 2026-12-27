# @ng-ar/dropbox-sync

Dropbox backup and transactional restore for standalone Angular 22 apps. The reusable panel works in supported browsers and Capacitor Android.

## Installation

```sh
npm install @ng-ar/dropbox-sync@22.3.0 @lucide/angular@^1.91.0 @capacitor/core@^8
```

| Dependency | Version | Installation |
| --- | --- | --- |
| `@angular/core`, `@angular/common` | `^22.0.0` | Peers supplied by the Angular app |
| `@lucide/angular` | `^1.91.0` | Required peer for panel icons |
| `@capacitor/core` | `^8.0.0` | Required peer, including browser builds |
| `tslib` | `^2.3.0` | Installed transitively |
| `@ng-ar/backup-core` | `^22.0.0` | Shared backup codec, installed transitively |
| `@capacitor/android`, `@capacitor/cli` | 8.x | Android hosts only. Match your Capacitor version |
| `io.github.actionanand.ar:dropbox-sync` | `1.6.0` | Resolved by the plugin from [Maven Central](https://central.sonatype.com/artifact/io.github.actionanand.ar/dropbox-sync/1.6.0) |

Use `@ng-ar/dropbox-sync/headless` for providers, the cloud service and its
contracts without importing panel code. Existing `DropboxSyncPanel` imports
remain available. Use `@ng-ar/backup-ui` for the combined manual and cloud panel.

## Browser quick start

Register the exact HTTPS redirect for your panel in a scoped Dropbox App Folder app. Enable `account_info.read`, `files.metadata.read`, `files.content.read` and `files.content.write`. Use the public App Key. Keep the App Secret on the server.

```ts
import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { DropboxSyncPanel, provideDropboxSync } from '@ng-ar/dropbox-sync';
import { notesAdapter } from './notes-adapter';

@Component({ selector: 'app-root', imports: [DropboxSyncPanel], template: '<ng-ar-dropbox-sync />' })
class App {}

bootstrapApplication(App, {
  providers: provideDropboxSync({
    appName: 'Notes', appKey: '<public-dropbox-app-key>', namespace: 'notes',
    directory: '/notes', prefix: 'Notes',
    redirectUri: 'https://example.org/settings', adapter: notesAdapter,
  }),
});
```

Implement the `DropboxDataAdapter` contract with your app schema. Take consistent snapshots, use a stable logical fingerprint, validate incoming data, and compare the expected local revision inside the restore transaction. A read-only adapter returns `canReplace: false` and `canMerge: false`. Browser authorization and backup journal operations require a secure context and Web Locks.

## Capacitor Android quick start

```ts
import { provideNativeDropboxSync } from '@ng-ar/dropbox-sync';

export const dropboxProviders = provideNativeDropboxSync({
  nativeOnly: true, appName: 'Notes', appKey: '<public-dropbox-app-key>',
  namespace: 'notes', directory: '/notes', prefix: 'Notes',
});
```

Register these providers at bootstrap or on the route and import `DropboxSyncPanel` as in the browser setup. A combined browser and Android app can keep `provideDropboxSync` with its browser adapter.

Initialize the Maven facade and native adapter in `Application.onCreate`. Register them through `DropboxSyncApplication` or a `DropboxSyncHost` that delegates to `DropboxSyncRegistry`. Match the App Key, namespace, directory, prefix, extension, protection, compression and configured limits on both sides. Set the Android callback placeholder to `db-<app-key>` and Capacitor `loggingBehavior` to `none`. Run `npx cap sync android`.

Android requires API 26 or newer and an Angular-supported WebView. The reference build uses compile SDK 36, AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20 and JVM bytecode 17. The plugin also supports the AGP 8 Kotlin-plugin setup when the host supplies a compatible `org.jetbrains.kotlin.android` plugin. Validate your R8 build with a toolchain that reads Kotlin 2.4 metadata. [Native installation](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/INSTALLATION.md)

## Configuration

| Property | Type | Required | Default | Supported values |
| --- | --- | --- | --- | --- |
| `appName` | string | Yes | — | Display name |
| `appKey` | string | Live Dropbox | — | Public Dropbox App Key |
| `namespace` | string | Yes | — | Letters, digits, underscores and hyphens |
| `directory` | string | Yes | — | Slash-prefixed Dropbox path with nonempty segments of letters, digits, underscores and hyphens |
| `prefix` | string | Yes | — | Letters, digits, underscores and hyphens |
| `redirectUri` | string | Browser OAuth | — | Exact registered redirect URI |
| `adapter` | `DropboxDataAdapter` | `provideDropboxSync` | — | Browser snapshot, preview and guarded restore adapter |
| `nativeOnly` | literal `true` | `provideNativeDropboxSync` | — | Android-only provider using the registered native adapter |

| Property | Type | Required | Default | Supported values |
| --- | --- | --- | --- | --- |
| `extension` | string | No | `ards` | Letters and digits |
| `enabled` | boolean | No | `true` | Enables Dropbox cloud operations |
| `passwordProtection` | boolean | No | `false` | Require the backup password workflow. Use `true` for sensitive data |
| `passwordPolicy` | `BackupPasswordPolicy` | No | Below | Browser creation policy. Native uses the host policy |
| `compressionEnabled` | boolean | No | `true` | Compress new backups before optional encryption. Explicit `false` preserves uncompressed writes |
| `maximumBytes` | positive integer | No | Browser 64 MiB, native no configured cap | Stored backup limit in bytes |
| `maxDecodedBackupBytes` | positive integer | No | Browser 64 MiB, native adapter and format defaults | Decoded application payload limit in bytes |
| `retentionCount` | positive integer | No | Omitted (unlimited) | Android maximum retained backups when host policy permits. Keep it in sync with Maven `retentionCount` |
| `retentionScope` | string | No | `owned-only` | Android `owned-only` or `managed-directory` |
| `showAndroidSizeSettings` | boolean | No | `false` | Show preferences when native policy permits editing size |
| `showAndroidRetentionSettings` | boolean | No | `false` | Show preferences when native policy permits editing retention |
| `initialSchedule` | `SyncSchedule` | No | Browser defaults below | Browser initial schedule. Android reads the Maven schedule |
| `theme` | `SyncTheme` | No | `host` | `host`, `system`, `light`, `dark` |
| `hostTheme` | `() => 'system' \| 'light' \| 'dark'` | No | System theme | Host theme resolver used in `host` mode |

Compression reduces stored size. Password protection enables encryption. Stored bytes include the backup framing and optional encryption. Decoded bytes are the application payload after opening the backup. The browser caps each at 64 MiB and JavaScript-to-native snapshot staging has a separate 64 MiB ceiling. Larger Android datasets require a native `FileBackupDataAdapter` and suitable Maven limits. Maven's default for decoded compressed files is the smaller of 1 GiB and the effective stored cap. Native byte-array adapters also have a 64 MiB ceiling. [Storage and file adapters](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/FILE-BACKUPS.md)

To offer Android biometric reset, implement `DropboxBiometricResetHost` on the
existing application and supply the dataset's current `BackupAuthorization`
and an optional `BiometricResetPolicy`. Forward the app's existing preference
through `updateEnabled()`. The native prompt binds its grant to the verified
account and review. The existing password, file review and destructive
confirmation remain required. [Native biometric reset](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/BIOMETRIC-RESET.md)

For unlimited retention, omit `retentionCount` in Angular and set `retentionCount = null` in Maven. When the host permits preference edits, an empty retention field requests unlimited retention within the host policy.

## Browser password policy

| Property | Type | Required | Default | Supported values |
| --- | --- | --- | --- | --- |
| `minimumLength` | integer | No | 12 | Minimum Unicode code points |
| `maximumLength` | integer | No | 1024 | Maximum Unicode code points |
| `requireUppercase` | boolean | No | `false` | Require an uppercase letter |
| `requireLowercase` | boolean | No | `false` | Require a lowercase letter |
| `requireNumber` | boolean | No | `false` | Require a number |
| `requireSpecialCharacter` | boolean | No | `false` | Require punctuation or a symbol |
| `rejectWeakPasswords` | boolean | No | `true` | Screen for common and custom weak terms |
| `weakTerms` | readonly string array | No | Empty | Extra case-insensitive terms to reject |

## Schedule and network

| Property | Type | Required | Default | Supported values |
| --- | --- | --- | --- | --- |
| `frequency` | string | Yes, for a supplied schedule | `manual` | `off`, `manual`, `daily`, `weekly` |
| `time` | string | Yes | `03:00` | Local time in `HH:mm` |
| `weekday` | integer | Yes | 7 (Sunday) | ISO 1 (Monday) through 7 |
| `network` | string | Yes | `connected` | Browser `connected`. Android `connected`, `metered`, `unmetered`, `wifi` |

Browser scheduling runs while the page is available. Hidden tabs can be suspended, and closing the page can stop work. Android uses native validated-network policies and WorkManager. You can change the Android policy or disconnect while an eligible network is unavailable, subject to host authorization and operation ownership.

## Native background operations and notifications

Set these Maven `BackupOperationOptions` in the Android host.

| Property | Type | Required | Default | Supported values |
| --- | --- | --- | --- | --- |
| `foregroundWaitMillis` | nullable Long | No | `60000` (one minute) | Milliseconds. `0` minimizes immediately when eligible. `null` disables automatic minimization |
| `notifyOnCompletion` | Boolean | No | `true` | Native completion notifications |
| `notifyOnFailure` | Boolean | No | `true` | Native failure notifications |
| `notificationIcon` | resource ID | No | 0 | Host drawable or native fallback |
| `allowBackgroundRestore` | Boolean | No | `false` | Enable only with an authorized, transactional native adapter |
| `isAuthorized` | `() -> Boolean` | Protected hosts | Always allowed | Thread-safe host policy independent of the Activity |
| `manageNotificationPermission` | Boolean | No | `false` | Offer in-app controls. Keep disabled if another feature manages permission |
| `notificationPermissionTitle` | nullable String | No | `null` | Host-localized heading |
| `notificationPermissionDescription` | nullable String | No | `null` | Host-localized explanation |

Host lock or dataset replacement must revoke access through the native host boundary and enforce authorization inside the restore transaction. Notification management is optional and reuses the app's existing permission. The panel can display progress when notifications are denied. Android 26–32 uses system settings for notification management.

For custom UI, `DropboxSyncService.activeOperation()` exposes the current state. `cancelOperation(id)` requests native cancellation for that exact ID. `cancel()` cancels local work or detaches its JavaScript waiter. Use `unconsumedRestoreOperationIds()` and `consumeNativeRestoreReport(id)` for explicit delivery of a committed detached restore result.

## Component inputs and theming

| Property | Type | Required | Default | Supported values |
| --- | --- | --- | --- | --- |
| `language` | string | No | `en` | English, Tamil and Sanskrit language tags |
| `fallbackLanguage` | `SyncLanguage` | No | `en` | `en`, `ta`, `sa` |
| `translations` | `Partial<Record<SyncMessage, string>>` | No | Empty | Override individual strings |
| `themeMode` | `SyncTheme` | No | Provider theme | `host`, `system`, `light`, `dark` |

## Platform features

| Feature | Browser | Capacitor Android |
| --- | --- | --- |
| Backup | Bounded, append-only | Native byte or file adapter |
| Schedule | While the page is available | WorkManager and network policy |
| Progress | Current page | Native progress and reattachment by operation ID |
| Restore | Explicit review and host transaction | Same, with opt-in detached restore |
| Retention and forgotten-password reset | Unavailable | Available when allowed by host policy |
| Offline manual backup and restore | Host workflow | Host workflow using the separate Maven manual-backup API |

Native iOS is unsupported. A native-only provider rejects unsupported runtimes before starting browser OAuth.

## Upgrade from 22.1.0

Keep the existing adapter, namespace, backup naming and restore guards. Compression now defaults to `true`. Set it to `false` on both sides to keep the previous write format. Raw, ARGZ and ARDS v1–v3 remain readable. Run `npx cap sync android` and use a host toolchain that supports Maven 1.6.0. Hosts can adopt native file adapters and optional notification management independently.

## Troubleshooting and technical documentation

- If Android connection remains unverified, check the callback scheme, host registration and current network. The panel loads history after verification.
- If the panel cannot restore, verify the adapter's preview permissions, transaction guard and native host policy.
- For browser deployment, verify HTTPS, Web Locks, redirect configuration and the scopes on the Dropbox registration.
- See the [integration guide](https://github.com/actionanand/angular-lib-demo/blob/dc679841ddb7f1ea7ae8d7c495f2e7543c31073e/documentation/DROPBOX-SYNC-BACKGROUND-TRANSFERS.md), [native operation lifecycle](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/BACKGROUND-OPERATIONS.md) and [manual-backup API](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.0/documentation/MANUAL-BACKUPS.md).
