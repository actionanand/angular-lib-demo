# @ng-ar/dropbox-sync

[Full documentation on GitHub](https://github.com/actionanand/angular-lib-demo/blob/main/projects/dropbox-sync/README.md) · [Live demo](https://actionanand.github.io/angular-lib-demo/dropbox-sync)

**22.3.6 candidate** includes the 22.3.5 Dropbox recovery and foreground progress fixes and upgrades both Android bridges to Maven Central 1.6.3 for background scheduling, network recovery and notifications.

Dropbox backup and transactional restore for standalone Angular 22 apps. The reusable panel works in supported browsers and Capacitor Android.

## Installation

```sh
npm install @ng-ar/dropbox-sync@22.3.6 @lucide/angular@^1.91.0 @capacitor/core@^8
```

| Dependency | Version | Installation |
| --- | --- | --- |
| `@angular/core`, `@angular/common` | `^22.0.0` | Peers supplied by the Angular app |
| `@lucide/angular` | `^1.91.0` | Required peer for panel icons |
| `@capacitor/core` | `^8.0.0` | Required peer, including browser builds |
| `tslib` | `^2.3.0` | Installed transitively |
| `@ng-ar/backup-core` | `22.3.6` | Shared backup codec, installed transitively |
| `@capacitor/android`, `@capacitor/cli` | 8.x | Android hosts only. Match your Capacitor version |
| `io.github.actionanand.ar:dropbox-sync` | `1.6.3` | Resolved by the plugin from [Maven Central](https://central.sonatype.com/artifact/io.github.actionanand.ar/dropbox-sync/1.6.3) |

Zone.js is not required. Both zoneless and Zone.js hosts are compatible. The native Android bridge uses Maven Central; no separate manual installation of the AAR is required. The host must supply its own compatible Capacitor and Android configuration.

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

Android requires API 26 or newer and an Angular-supported WebView. The reference build uses compile SDK 36, AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20 and JVM bytecode 17. The plugin also supports the AGP 8 Kotlin-plugin setup when the host supplies a compatible `org.jetbrains.kotlin.android` plugin. Validate your R8 build with a toolchain that reads Kotlin 2.4 metadata. [Native installation](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.3/documentation/INSTALLATION.md)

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
| `requireEncryptedRestore` | boolean | No | `false` | Require authenticated ARDS v1–v3 before preview and apply |
| `passwordPolicy` | `BackupPasswordPolicy` | No | Below | Browser creation policy. Native uses the host policy |
| `compressionEnabled` | boolean | No | `true` | Compress new backups before optional encryption. Explicit `false` preserves uncompressed writes |
| `maximumBytes` | positive safe integer | No | Browser 64 MiB, native no configured cap | Browser 1–67,108,864 bytes; native host limits |
| `maxDecodedBackupBytes` | positive safe integer | No | Browser 64 MiB, native adapter and format defaults | Browser 1–67,108,864 bytes; native adapter/format limits |
| `retentionCount` | positive integer | No | Omitted (unlimited) | Android maximum retained backups when host policy permits. Keep it in sync with Maven `retentionCount` |
| `retentionScope` | string | No | `owned-only` | Android `owned-only` or `managed-directory` |
| `showAndroidSizeSettings` | boolean | No | `false` | Show preferences when native policy permits editing size |
| `showAndroidRetentionSettings` | boolean | No | `false` | Show preferences when native policy permits editing retention |
| `initialSchedule` | `SyncSchedule` | No | Browser defaults below | Browser initial schedule. Android reads the Maven schedule |
| `theme` | `SyncTheme` | No | `host` | `host`, `system`, `light`, `dark` |
| `hostTheme` | `() => 'system' \| 'light' \| 'dark'` | No | System theme | Host theme resolver used in `host` mode |

Compression reduces stored size. Password protection enables encryption. Stored bytes include the backup framing and optional encryption. Decoded bytes are the application payload after opening the backup. The browser caps each at 64 MiB and JavaScript-to-native snapshot staging has a separate 64 MiB ceiling. Larger Android datasets require a native `FileBackupDataAdapter` and suitable Maven limits. Maven's default for decoded compressed files is the smaller of 1 GiB and the effective stored cap. Native byte-array adapters also have a 64 MiB ceiling. [Storage and file adapters](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.3/documentation/FILE-BACKUPS.md)

To offer Android biometric reset, implement `DropboxBiometricResetHost` on the
existing application and supply the dataset's current `BackupAuthorization`
and an optional `BiometricResetPolicy`. Forward the app's existing preference
through `updateEnabled()`. The native prompt binds its grant to the verified
account and review. The existing new-password/confirmation dialog, file review and explicit destructive
confirmation remain required; the forgotten old password itself is not required for an authorized recovery reset. A valid native grant is single-use and expires; an unverified JavaScript flag cannot authorize a reset. [Native biometric reset](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.3/documentation/BIOMETRIC-RESET.md)

Strict restore applies to standalone and native-only providers. Raw and
unencrypted ARGZ input return `invalid-backup`. Supported encrypted archives
still accept their original passwords. Changing from permissive to strict
requires a new preview before applying. Both the registered Maven configuration
and Angular provider must use the same policy. A mismatch or older bridge
returns `configuration`.

```kotlin
val strictConfig = existingDropboxConfig.withEncryptedRestoreRequired(true)
```

```ts
provideNativeDropboxSync({
  nativeOnly: true, appName: 'Notes', namespace: 'notes',
  directory: '/notes-backups', prefix: 'Notes', extension: 'ards',
  passwordProtection: true, requireEncryptedRestore: true, compressionEnabled: true,
});
```

Supply the matching public App Key to both sides for a live account. With
`provideDropboxSync`, supply the browser adapter and use the same policy
fields. Write protection and compression are independent of restore policy.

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

Maven 1.6.3 reconciles missing or stale scheduled work on startup, foreground
resume and network or authorization changes, and recovers stale waiting state
from WorkManager. Transfer notifications distinguish finishing from verified
success. Temporary WorkManager or storage errors also restart observation
of waiting notifications with backoff from one second up to 60 seconds. The
original schedule deadline still applies. Dismissing a recovered notice stops
its observer. Retiring a notice leaves backup execution and retry ownership
with WorkManager. [Native release notes](https://github.com/actionanand/ar-dropbox-sync/releases/tag/1.6.3)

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


### Custom colors, spacing and typography

Use the host's global stylesheet (or a scoped wrapper class) to set the inherited CSS custom properties. This works with Angular's default component style encapsulation; there is no need for `::ng-deep` or to edit the library's styles. Pass `[themeMode]="'light'"` or `[themeMode]="'dark'"` to choose the built-in fallback palette, then override tokens. With `system` the palette follows `prefers-color-scheme`. On the Dropbox panel, `host` uses `hostTheme()` if supplied, otherwise system mode; the manual panel's `host` mode follows the system fallback and inherited custom properties. A combined panel allows one explicit `themeMode` to override both.

```html
<div class="my-backup-theme" [class.dark]="darkMode()">
  <ng-ar-dropbox-sync [themeMode]="darkMode() ? 'dark' : 'light'" />
</div>
```

```css
/* styles.scss: example brand palette shared by both panels */
.my-backup-theme {
  --ng-ar-ds-primary: #2458a6;
  --ng-ar-ds-primary-hover: #19417c;
  --ng-ar-ds-primary-contrast: #fff;
  --ng-ar-ds-surface: #fff;
  --ng-ar-ds-text: #172033;
  --ng-ar-ds-muted: #4b586c;
  --ng-ar-ds-border: #d7deea;
  --ng-ar-ds-danger: #a32f38;
  --ng-ar-ds-background: #f1f5fb;
  --ng-ar-ds-secondary-surface: #e4edf9;
  --ng-ar-ds-primary-soft: #d9e7fa;
  --ng-ar-ds-radius: .9rem;
  --ng-ar-ds-control-radius: .55rem;
  --ng-ar-ds-space: 1rem;
  --ng-ar-ds-shadow: 0 8px 24px #15274518;
  --ng-ar-ds-font: system-ui, sans-serif;
  --ng-ar-ds-dialog-width: 36rem;
}
.my-backup-theme.dark {
  --ng-ar-ds-primary: #8bb9ff;
  --ng-ar-ds-primary-hover: #b4d2ff;
  --ng-ar-ds-primary-contrast: #101a2d;
  --ng-ar-ds-surface: #182233;
  --ng-ar-ds-text: #eef3ff;
  --ng-ar-ds-muted: #b4c0d5;
  --ng-ar-ds-border: #40516e;
  --ng-ar-ds-danger: #ffb4b4;
  --ng-ar-ds-background: #101928;
  --ng-ar-ds-secondary-surface: #253349;
  --ng-ar-ds-primary-soft: #314c74;
  --ng-ar-ds-shadow: 0 8px 24px #0005;
}
```

Toggle the wrapper's `dark` class together with the panel's dark mode (for example `[class.dark]="darkMode()"`). Here `darkMode` is the host's own boolean signal. For standalone Dropbox or Manual Backup panels substitute their selector. Use accessible foreground/background contrast and test light and dark modes.

| Custom property (prefix `--ng-ar-ds-`) | Used by | Default/fallback |
| --- | --- | --- |
| `primary` | Both | Light #28684e; dark manual #79cba3, Dropbox #65b890 |
| `primary-hover` | Both | Light #17523b; dark manual #a1ddb8, Dropbox #8fd0ae |
| `primary-contrast` | Both | Light #fff; dark manual #15231b, Dropbox #10291e |
| `surface` | Both | Light #fff; dark #17211c |
| `text` | Both | Light #17251e; dark #edf4ef |
| `muted` | Both | Light manual #56645d, Dropbox #5f6c65; dark manual #aebcb3, Dropbox #a3b1a9 |
| `border` | Both | Light manual #dce4dc, Dropbox #dde3dd; dark manual #39483f, Dropbox #2e3d35 |
| `danger` | Both | Light manual #9e3434, Dropbox #a94440; dark manual #ffa8a3, Dropbox #efaaa5 |
| `radius` | Both | 1rem |
| `control-radius` | Both | Manual .65rem; Dropbox .6rem (some surfaces .75rem) |
| `space` | Both | Responsive .75–1.25rem |
| `shadow` | Both | Theme-dependent built-in elevation |
| `font` | Both | inherit |
| `dialog-width` | Both | 33rem, bounded by viewport |
| `background` | Dropbox | Light #f5f6f1; dark #101713 |
| `secondary-surface` | Dropbox | Light #eef1eb; dark #1f2c25 |
| `primary-soft` | Dropbox | Light #e2efe8; dark #203b2f |
| `focus` | Dropbox | Primary color |
| `control-border` | Dropbox | Muted color |
| `control-height` | Dropbox | 2.75rem, minimum 44px |
| `icon-size` | Dropbox | 1.125rem, maximum 24px |

The manual panel also accepts `--ng-ar-ds-hover` and `--ng-ar-ds-contrast` as fallback aliases; prefer the shared primary tokens above. Native Android system dialogs and biometric prompts are controlled by Android, not these CSS values.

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

A browser restore verifies the current policy and the exact review immediately
before calling the host adapter. If the policy tightens during an asynchronous
read or cloud check, a review prepared under the permissive policy is rejected.
Reopen the backup to obtain a review under the current policy.

## Migrate from 22.3.4 or 22.3.5

If a Dropbox backup arrives while you are setting a password, the panel moves
to review or unlock. If all previously verified files are gone, explicitly
review the verified empty history before creating a new backup. Refresh can
recheck an uncertain upload. If its exact receipt is verified, the upload is
settled even after another device changes history. Any changed history still
requires an explicit review before the next Dropbox write.

The panel offers **Abandon pending upload** only when a complete listing
shows that the attempted file is absent and the previous history is unchanged.
Confirming checks the same attempt and listing again. When the file is missing
and history changed, a different file occupies the same path, or the journal
is unreadable, the browser retains the evidence and pauses new Dropbox writes.
Refresh to check again or review an available backup. Manual Backup, when
provided by the host, remains independent. Browser backups create separate
files and leave retention to Android.

Custom Angular panels can read `browserUploadRecovery()` for recovery details
and `canAbandonBrowserUpload()` to decide when to offer explicit abandonment.

The foreground loader is a modal above the active dialog. Its spinner remains
animated under reduced motion. Progress follows real activity and provides
cancellation when the engine allows it. Native background work keeps its
minimize controls.

Upgrade your existing suite dependency to 22.3.6. In a combined app,
`@ng-ar/backup-ui@22.3.6` resolves the other three packages automatically.
On Capacitor Android, run `npx cap sync android` and rebuild. Both plugins resolve Maven
Central 1.6.3 automatically. If your host pins the native dependency, align
it to 1.6.3. Keep the host authorization and existing data adapter.
Current password-policy options and encrypted backup compatibility carry
forward. [Migration guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.6-MIGRATION.md)

## Migrate from 22.3.3

Upgrade your existing direct Backup Suite dependency to 22.3.4. A combined app
needs only `@ng-ar/backup-ui@22.3.4` from the suite. It resolves the three
engine packages transitively. On Android, run `npx cap sync android` and
rebuild against Maven Central. If your host pins the native library directly,
align it to 1.6.2. Keep your adapter, settings and notification permissions.
[Migration guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.4-MIGRATION.md)

## Migrate from 22.3.2

Install 22.3.3 and run `npx cap sync android`. Keep Maven Central 1.6.1 and
the existing host reset policy. The reset review now follows native operation
completion as well as biometric preference changes. A busy check is temporary.
The observation ends when the review closes or the verified session changes.

An Android biometric grant is valid for one submission for the reviewed files
and native session. Expiration (about 60 seconds), disabling biometrics and
stopping the activity retire verification. Re-enabling biometrics lets the
user verify again when the current review remains valid. Review the account
and files again when native reset rejects the review. A fresh prompt does not
replace explicit deletion consent. The biometric reset path requires a fresh
proof after retirement. Start a new reset explicitly to use the ordinary path.
Headless confirmation UI can pass an optional `onRetired` callback to
`authenticateAndroidBiometricReset` and abort the owner when closing its review.
Authentication still requires the native prompt and an exact reviewed listing
with explicit destructive consent at confirmation.

## Migrate from 22.3.1

Upgrade the Android host to Maven 1.6.1 and resynchronize Capacitor with
22.3.3. Keep the adapter, namespace, account settings and existing imports.
Use matching Angular and Maven booleans when opting into strict restore.
[Suite migration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.3-MIGRATION.md)

## Upgrade from 22.1.0

Keep the existing adapter, namespace, backup naming and restore guards. Compression now defaults to `true`. Set it to `false` on both sides to keep the previous write format. Raw, ARGZ and ARDS v1–v3 remain readable. Run `npx cap sync android` and use a host toolchain that supports Maven 1.6.1. Hosts can adopt native file adapters and optional notification management independently.

## Troubleshooting and technical documentation

- If Android connection remains unverified, check the callback scheme, host registration and current network. The panel loads history after verification.
- If the panel cannot restore, verify the adapter's preview permissions, transaction guard and native host policy.
- For browser deployment, verify HTTPS, Web Locks, redirect configuration and the scopes on the Dropbox registration.
- See the [integration guide](https://github.com/actionanand/angular-lib-demo/blob/dc679841ddb7f1ea7ae8d7c495f2e7543c31073e/documentation/DROPBOX-SYNC-BACKGROUND-TRANSFERS.md), [native operation lifecycle](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.1/documentation/BACKGROUND-OPERATIONS.md) and [manual-backup API](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.1/documentation/MANUAL-BACKUPS.md).

## Complete adapter and headless usage

See the [complete notes adapter](https://github.com/actionanand/angular-lib-demo/blob/main/projects/backup-core/README.md#example-data-adapter); import `DropboxDataAdapter` from this package instead of installing Backup Core separately. Replace the sample's in-memory update with your own database transaction and host authorization.

```ts
import { inject } from '@angular/core';
import { DropboxSyncService, type BackupEntry } from '@ng-ar/dropbox-sync/headless';

export class CloudBackupActions {
  readonly sync = inject(DropboxSyncService);

  connect() { return this.sync.connect(); }
  backupNow() { return this.sync.syncNow(); }
  createSeparateBackup() { return this.sync.createBackup(); }
  review(file: BackupEntry, historicalPassword?: string) {
    return this.sync.previewRestore(file, historicalPassword);
  }
  // Invoke only after displaying the review and obtaining explicit user approval.
  confirmReplace() { return this.sync.restore('replace'); }
}
```

Register `provideDropboxSync` in the same provider scope. On a browser encrypted configuration, use `setBrowserSessionPassword(password, confirmation)` for a new empty directory, or supply the needed historical password to review an encrypted backup. Android uses native create/unlock and the Maven credential vault. Keep history-password retries scoped to the selected restore. Do not force a replacement or silently bypass reviews.

| API | Usage |
| --- | --- |
| `connect()`, `refresh()`, `disconnect()` | Connect, refresh verified history, disconnect |
| `account()`, `session()`, `history()`, `historyStale()` | Verified current connection and history |
| `syncNow(password?, confirmation?, owner?)`, `createBackup(...)` | Sync or create separate backup |
| `runAndroidBackup(force = false, owner?)` | Typed native backup outcome |
| `previewRestore(file, password?, current = false, owner?)` | Preview historical/current backup |
| `restoreReview()`, `restoreFile()`, `dismissRestore(owner?)` | Inspect or dismiss review |
| `restore(mode, owner?)` | Apply replace/merge only following user review and consent |
| `reviewKeepLocal(file, owner?)`, `keepLocal(file, password?, confirmation?, owner?)` | Review and create a separate backup when keeping local data |
| `rotatePassword(old, next, confirmation, owner?)` | Verify existing head; rotate via supported platform |
| `setBrowserSessionPassword(password, confirmation, owner?)` | Browser session credential |
| `setAndroidBackupPassword(action, password, confirmation?, owner?)` | Native action create/unlock |
| `validateAndroidBackupPassword(password, owner?)` | Native policy verification |
| `setAndroidSchedule(schedule, owner?)` | Native schedule |
| `activeOperation()`, `transferProgress()`, `operation()` | Operation/progress signals |
| `cancel()`, `cancelOperation(id)`, `minimizeOperation(id, minimized)` | Local waiter or exact native operation control |
| `unconsumedRestoreOperationIds()`, `consumeNativeRestoreReport(id)` | Detached restore report ownership |
| `androidNotifications(action = 'status')` | Status, request or settings (Android only) |
| `setHostAccess(allowed)` | Retire application access; native revocation remains the host's responsibility |
| `observeAndroidBiometricReset(ticket, update, owner)`, `authenticateAndroidBiometricReset(ticket, requestId, title, cancel, owner)` | Observe and obtain native reset authorization for a verified reset review |

Methods that accept an optional owner AbortSignal should be bound to the originating UI lifetime. Native irreversible actions still require native policy and fresh user consent. Use the ready-made panel for the complete destructive reset and credential UI.

### Advanced provider options

`provideDropboxSync(config, transport?, options?)` accepts a configuration object or a factory, an optional custom transport object or factory (default: native or browser transport based on runtime), and `{ memoryJournal?: boolean }` (default false; effective only with a custom transport). The mock transport is intended for isolated tests and demos. Do not use an in-memory test journal for a live account. `provideNativeDropboxSync(config)` accepts a native-only object or factory with `nativeOnly: true`, and does not require the web adapter.

For protected hosts start closed by providing the shared `INITIAL_BACKUP_HOST_ACCESS` before service construction, or use combined Backup UI with `initialHostAccess: false`. Angular access changes are not a substitute for native authorization or atomic store checks.

### Optional reusable password components

`BackupPasswordField` (`ng-ar-backup-password-field`) exposes required `label`, `value` and `visibilityLabel` inputs, optional `visible` (false) and `autocomplete` (current-password or new-password, default current-password), and `changed` (string) / `visibility` (void) outputs.

`BackupPasswordRules` (`ng-ar-backup-password-rules`) accepts required `metLabel` and `rules` (readonly array of { label: string, passed: boolean }). It renders dynamic indicators only, not authentication or native authorization.

### Migration and operational troubleshooting

For apps upgrading from 22.0.x or later, keep namespace, remote folder, prefix, extension, data adapter/revision guard and app registration. Upgrade the native host to Maven 1.6.1 and sync Capacitor. Review the compression default (true) and preserve existing credential/protection and retention choices. For large receipt data, use the native file adapter for Dropbox; manual file transfer is separately opt-in in Manual Backup. The 64 MiB browser/legacy limit is a ceiling, not a guaranteed allocation on low-memory devices.

When a peer dependency warning appears, match the versions in the installation table; do not install Zone.js to resolve a missing peer. A protected app must restore authorization only after its native host approves access. For expired/revoked biometric proof start a new prompt and review; never retry a destructive action using stale consent. See the [combined Backup UI guide](https://www.npmjs.com/package/@ng-ar/backup-ui) and [Maven 1.6.1 host integration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-MAVEN-161-INTEGRATION.md).
