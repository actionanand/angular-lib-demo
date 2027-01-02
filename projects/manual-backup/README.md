# @ng-ar/manual-backup

[Full documentation on GitHub](https://github.com/actionanand/angular-lib-demo/blob/main/projects/manual-backup/README.md) · [Live demo](https://actionanand.github.io/angular-lib-demo/backup-restore)

**22.3.6 candidate** includes the 22.3.5 Dropbox recovery and foreground progress fixes and upgrades both Android bridges to Maven Central 1.6.3 for background scheduling, network recovery and notifications.

Headless offline backup and restore for Angular 22 browsers and Capacitor Android.
The library prepares one file for repeated save or share attempts and uses a
review ticket for explicit transactional restore. It works without a Dropbox
account or App Key.

## Installation

```sh
npm install @ng-ar/manual-backup@22.3.6 @capacitor/core@^8
```

Angular `^22.0.0` core and common are peers. `@ng-ar/backup-core@22.3.6` installs as a
dependency. Install `@ng-ar/backup-ui` if you need the ready-made panel.

| Dependency | Supported version | How installed |
| --- | --- | --- |
| `@angular/core`, `@angular/common` | `^22.0.0` | Peer dependencies supplied by the Angular app |
| `@capacitor/core` | `^8.0.0` | Required peer, including browser builds |
| `@capacitor/android`, `@capacitor/cli` | Matching Capacitor 8.x | Install for native Android only |
| `tslib` | `^2.3.0` | Automatic dependency |
| `@ng-ar/backup-core` | `22.3.6` | Automatic dependency |
| AR Dropbox Sync Maven | `1.6.3` | Automatically resolved by the Android plugin from Maven Central |
| Zone.js | — | Not required; zoneless and Zone.js host apps supported |

No Dropbox App Key or Lucide dependency is required by the headless Manual Backup package. For the optional ready-made UI, install Backup UI with its documented peers.

## Provider and host adapter

```ts
import { provideManualBackup } from '@ng-ar/manual-backup';
import { notesAdapter } from './notes-adapter';

export const backupProviders = provideManualBackup({
  appName: 'Notes', namespace: 'notes', adapter: notesAdapter,
});
```

Use `notesAdapter` from the [host adapter example](https://github.com/actionanand/angular-lib-demo/blob/main/projects/backup-core/README.md#example-data-adapter); import its type from this package instead of adding a direct Backup Core dependency. Spread `backupProviders` into the Angular application or owning route providers. Inject `ManualBackupService` from the same provider scope for a custom UI.

## Configuration

| Property | Type | Required | Default | Supported values | Purpose |
| --- | --- | --- | --- | --- | --- |
| `appName` | string | Yes | — | Display name | Name the application |
| `namespace` | string | Yes | — | 1–64 letters, digits, underscores or hyphens | Stable dataset and credential scope |
| `adapter` | `BackupDataAdapter` | Yes | — | Host adapter | Snapshot, validation and revision-guarded restore |
| `prefix` | string | No | `Backup` | Letters, digits, underscores, hyphens | Filename prefix |
| `extension` | string | No | `ards` when allowed, otherwise first `restoreExtensions` entry | 1–16 letters/digits; optional leading dot is removed | Filename extension |
| `filename` | `(date: Date) => string` | No | Prefix + ISO UTC timestamp (colons/dots replaced by hyphens) + extension | Nonempty, at most 180 characters, with no slashes, control or bidi formatting characters, or dot-only filename | Override output naming within the restore allowlist |
| `passwordProtection`, `compressionEnabled` | boolean | No | `true`, `true` | `true`, `false` | Control future writes |
| `passwordPolicy` | `BackupPasswordPolicy` | No | 12–1024 characters and weak-term checking | Length and optional character rules | Set password requirements |
| `maximumBytes`, `maxDecodedBackupBytes` | positive integer | No | 64 MiB each | 1 byte through 64 MiB | Bound stored and decoded bytes in the browser and legacy Android transport |
| `nativeFiles` | `{ maximumBytes?: number; maxDecodedBackupBytes?: number }` | No | Omitted | 256 MiB each when enabled, configurable through 1 GiB | Enable the Android file API with separate stored and decoded limits |
| `requireEncryptedRestore` | boolean | No | `false` | Require authenticated ARDS v1–v3 | Browser, Android byte-array and Android file-backed restore |
| `restoreExtensions` | readonly string[] | No | All filenames | Nonempty list of 1–16 alphanumeric extension names, case-insensitive, with an optional leading dot | Picker hint and validation of generated, save-picker and restore filenames |
| `legacyExtensions` | readonly string[] | No | Omitted | Case-insensitive extension names, optional leading dot | Recognize host legacy files |
| `legacyDecode` | `(file: File, password: string \| undefined, signal: AbortSignal) => Promise<Blob \| undefined>` | No | Omitted | Return decoded payload or undefined to fall back to built-in decoder | Validate host legacy formats |
| `saveEnabled`, `shareEnabled` | boolean | No | `true`, `true` | `true`, `false` | Enable supported save and share actions |
| `datasetBusy` | `() => boolean` | No | Omitted | Host callback | Coordinate ownership with another backup engine |

Strict restore returns `invalid-backup` for raw and unencrypted ARGZ
files. Supported encrypted archives accept their original passwords.
Strict restore skips the legacy decoder. With the default permissive policy,
raw, ARGZ and configured legacy restores remain available. After reading or
inspecting a file, the service checks the current policy, cancellation,
authorization and selection before giving the file to the legacy decoder.

```ts
provideManualBackup({
  appName: 'Private notes', namespace: 'private-notes', adapter: notesAdapter,
  extension: 'notes', restoreExtensions: ['notes'],
  passwordProtection: true, requireEncryptedRestore: true, compressionEnabled: true,
  nativeFiles: {},
});
```

The optional extension list expects a name up to 180 characters with one
dot and a listed extension. The browser exposes an input hint. Android
offers MIME filtering where the provider supports it and validates the
reported display name before staging. The engine checks content separately.

With an allowlist, the default filename keeps the normal ARDS extension if
the list accepts it. Otherwise it uses the first entry. An explicit extension
or custom filename must produce an allowed name. Preparation rejects a
mismatch before taking a snapshot. If a platform save picker returns an
incompatible filename, the library rejects the save before writing backup
data. Browser and Android use the same filename rules.

If the restore policy tightens while data is being decoded, compared or
approved, the library checks authenticated review provenance again just before
calling the host preview or restore transaction. Open the file again to obtain
a review under the current policy.

## Password policy

| Property | Type | Default | Meaning |
| --- | --- | --- | --- |
| `minimumLength` | integer | 12 | Minimum Unicode code points |
| `maximumLength` | integer | 1024 | Maximum Unicode code points |
| `requireUppercase` | boolean | false | Require an uppercase letter |
| `requireLowercase` | boolean | false | Require a lowercase letter |
| `requireNumber` | boolean | false | Require a number |
| `requireSpecialCharacter` | boolean | false | Require a Unicode punctuation or symbol |
| `rejectWeakPasswords` | boolean | true | Reject common weak substrings and configured terms |
| `weakTerms` | readonly string[] | Empty | Extra case-insensitive substrings to reject |

Use sensible positive lengths with minimum no greater than maximum. The browser policy counts Unicode code points and rejects unpaired surrogates. Its default weak terms include `password`, `123456789` and `qwerty`. The native Maven policy can enforce additional requirements; validate native passwords using the native API rather than treating browser validation as authorization.

## Operations and custom UI

`prepare()` returns an operation-owned file ID. Reuse it for `save(id)` and
`share(id)`. `preview(file)` validates the decoded data and returns a review ID.
Apply an allowed mode with `restore(id, mode, true)`. A historical password is
used only for the selected file via `retryPreview(password)`. Password reset
affects future writes. Browser passwords stay in the service session.

Android requires API 26, a supported WebView, Capacitor 8 and the published
`io.github.actionanand.ar:dropbox-sync:1.6.3`. Implement `CoordinatedManualBackupHost`
to supply the original token from one `BackupAuthorizationCoordinator` per dataset.
Revoke it at the native host lock or dataset replacement boundary. Applications
using `ManualBackupHost` alone retain generation checks and legacy credential
commit behavior. Set Capacitor `loggingBehavior` to `none` and run
`npx cap sync android`. The bridge fixes the restore policy at authorization binding and constructs
the Maven password manager with that policy. An older bridge that cannot
confirm strict enforcement reports `configuration`. Synchronize Capacitor
with the matching npm package before enabling strict mode.

The plugin uses the Maven Keystore-backed manual vault,
Android document intents and a private file provider. Native iOS is unsupported. Use a compatible Kotlin toolchain (the reference build uses Kotlin 2.4.20, AGP 9.3.1, Gradle 9.5.0 and compile SDK 36; the native library requires Kotlin 2.4 metadata support). Check a minified R8 build with the actual host toolchain.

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

### Headless save, share and restore

```ts
import { inject } from '@angular/core';
import { ManualBackupService } from '@ng-ar/manual-backup';

// In an Angular component or service with the provider in scope:
export class NotesBackupActions {
  readonly backup = inject(ManualBackupService);

  async createPassword(password: string, confirmation: string) {
    await this.backup.whenAuthorizationReady();
    await this.backup.setPassword(password, confirmation);
  }

  async prepareAndSave() {
    await this.backup.whenAuthorizationReady();
    const prepared = await this.backup.prepare();
    try {
      return await this.backup.save(prepared.id);
    } finally {
      this.backup.discardPrepared(prepared.id);
    }
  }

  async reviewFile(file: File, password?: string) {
    return this.backup.preview(file, password);
  }

  // Invoke only after displaying the review and obtaining explicit consent.
  async confirmReplacement(reviewId: string) {
    await this.backup.restore(reviewId, 'replace', true);
  }
}
```

For Android pickers use `await backup.pickNativeBackup()`. The selection may be a browser-compatible File or an opaque native selection, or undefined on cancellation. Pass it directly to `preview()`. Do not convert native handles to full Base64, or call the byte-only `pickNativeFile()` for large payloads. Release an unused native selection with `releaseNativeSelection(selection)` and dismiss a retired review. For web, read the selected File from an ordinary file input. Show the review summary/details and only enable allowed modes. If the saved password is wrong, prompt for the historical password and use `retryPreview(password)`; it does not replace the saved credential.

| API | Result / purpose |
| --- | --- |
| `refreshPasswordState()`, `credentialState()` | `not-configured`, `configured` or `unavailable` |
| `validatePassword(value)` | Browser policy failures; native validation is authoritative |
| `setPassword(password, confirmation)` | Create credential |
| `changePassword(current, password, confirmation)` | Change using current password |
| `resetPassword(password, confirmation, true)` | Explicit reset; affects future backups |
| `prepare()`, `prepared()` | Prepared metadata: id, filename, size, encrypted, compressed |
| `save(id)`, `share(id)`, `canShare()` | Reuse prepared file, check availability before share |
| `discardPrepared(id?)` | Release an unused preparation; omitted ID releases current one |
| `pickNativeBackup()`, `pickNativeFile()` | Native selection; the latter is the legacy byte path |
| `releaseNativeSelection(selection)` | Release an unused opaque file selection |
| `preview(file, password?)`, `retryPreview(password)` | Review metadata and id, no data replacement |
| `review()`, `dismissRestore(id?)` | Current review / retire review and associated selection |
| `restore(id, mode, true)` | Guarded `replace` or `merge` after consent |
| `restoreResult()`, `acknowledgeRestore(id)` | Observe and clear the operation's result |
| `operation()`, `cancelOperation(id)` | Current operation; request cancellation by exact ID |
| `transferProgress()`, `saveProgress()` | Bytes/total and document write stage |
| `setHostAccess(allowed)`, `hostAccess()` | Retire or grant service access in coordination with the native host |
| `authorizationStatus()`, `authorizationReady()`, `whenAuthorizationReady()`, `retryNativeAuthorization()` | Query, await and retry the current binding |
| `biometricAvailability()`, `observeBiometricAvailability()`, `stopBiometricAvailability()` | Native policy state (HIDDEN, DISABLED, UNAVAILABLE, BUSY, AVAILABLE) and lifecycle |
| `authenticateBiometricReset(title, cancel)`, `dismissBiometricReset()` | Obtain/release opaque native proof for the current request |
| `resetPasswordWithBiometrics(password, confirmation, true)` | Single-use native authorization; a rejected proof cannot change credentials |

Save/share returns `saved`, `download-started`, `share-opened` or `cancelled`. A download or share handoff is not proof the recipient saved a file. On cancellation or route close, retire unused IDs. After the restore enters the host adapter, the transaction is noncancellable by the UI.

For standalone protected hosts, arrange access before service construction (use the shared `INITIAL_BACKUP_HOST_ACCESS` token from Backup Core if required as a direct dependency), or use `provideBackup({ initialHostAccess: false, ... })`. On native lock, revoke the host's real authorization first and then notify the Angular service. Never treat JS access state as proof of authentication.

## Optional panel, localization and custom theme

This package is headless, so there are no component inputs or CSS tokens here. For a ready-made manual-only panel, use `@ng-ar/backup-ui` and omit Dropbox configuration; see its [configuration and custom-theme reference](https://github.com/actionanand/angular-lib-demo/tree/main/projects/backup-ui). Alternatively mount `ManualBackupPanel` from Backup UI with the standalone provider. The panel supports English, Tamil and Sanskrit; `themeMode` accepts host/system/light/dark and custom CSS variables. A manual-only Android host does not need cloud setup, notification permissions or the Dropbox bridge allowlist entry.

For a manual-only ready-made panel, install the combined UI (no direct engine
dependencies are needed unless you use their standalone APIs):

```sh
npm install @ng-ar/backup-ui@22.3.6 @capacitor/core@^8 @lucide/angular@^1.91.0
```

```ts
import { BackupRestorePanel, provideBackup } from '@ng-ar/backup-ui';
import { notesAdapter } from './notes-adapter';

// Add these providers to your app or route. Omit Dropbox configuration.
export const providers = provideBackup({
  appName: 'Notes', namespace: 'notes', adapter: notesAdapter,
  manual: { nativeFiles: {} }, theme: 'system',
});
// Import BackupRestorePanel into the standalone component that renders it.
```

```html
<div class="notes-backup">
  <ng-ar-backup-restore language="en" themeMode="light" />
</div>
```

```css
/* Global host stylesheet. Inherited CSS variables; no ::ng-deep needed. */
.notes-backup {
  --ng-ar-ds-primary: #2458a6;
  --ng-ar-ds-primary-hover: #19417c;
  --ng-ar-ds-primary-contrast: #fff;
  --ng-ar-ds-surface: #fff;
  --ng-ar-ds-text: #172033;
  --ng-ar-ds-border: #d7deea;
  --ng-ar-ds-radius: .9rem;
}
.notes-backup.dark {
  --ng-ar-ds-primary: #8bb9ff;
  --ng-ar-ds-primary-hover: #b4d2ff;
  --ng-ar-ds-primary-contrast: #101a2d;
  --ng-ar-ds-surface: #182233;
  --ng-ar-ds-text: #eef3ff;
  --ng-ar-ds-border: #40516e;
}
```

For explicit dark mode, set `themeMode="dark"` and the wrapper's `dark` class
together. For system mode, use the built-in system palette unless you supply
matching light/dark overrides. The headless engine owns no UI; all visual token
defaults, localization overrides and panel inputs are in the
[Backup UI theme reference](https://github.com/actionanand/angular-lib-demo/blob/main/projects/backup-ui/README.md#theme-customization).
For protected hosts, set `initialHostAccess: false` and open it only after the
independent native authorization boundary approves access.


## Migrate from 22.3.4 or 22.3.5

The panel shares the foreground loading overlay with Dropbox. The loader
announces the active work and provides cancellation where supported. Android
document selection, sharing and biometric prompts retain their own controls.
New passwords use the configured rules; historical restore passwords still
authenticate the file under its original password.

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
your existing namespace and adapter. When a native credential operation is
in progress, an open settings dialog shows that biometric verification is
temporarily busy. The service refreshes after the operation settles and clears
the observation when the dialog closes or authorization changes. A disabled
preference or unavailable Android authenticator still disables the action.

`biometricResetVerified()` is a read-only signal for native confirmation UI.
It clears when the one-use grant expires (about 60 seconds), when the native
policy disables biometrics, when the activity stops, or when the proof is
used or dismissed. Keep the biometric confirmation path selected and call
`authenticateBiometricReset` again after the native action becomes available.
Only `resetPasswordWithBiometrics` submits that proof. The Android bridge and
Maven recheck the exact grant at submission. A host can still start an ordinary
reset explicitly through its separate flow.

## Migrate from 22.3.1

Upgrade the matching suite packages, synchronize Capacitor and retain the
same namespace and host authorization provider. For strict mode, review
required archives under the new policy and keep their original passwords
available. [Suite migration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.3-MIGRATION.md)

## Troubleshooting

- `password-required` or `wrong-password`: configure a password for future backups or retry the selected historical file; never overwrite the original credential for a one-off retry.
- `too-large`: check stored and decoded caps independently, enable `nativeFiles` for large Android receipts and leave adequate cache space.
- `local-changed` or `conflict`: discard the outdated review and request a fresh preview.
- `permission` or unavailable authorization: check native host registration and current generation; retry the binding only after the host authorizes it.
- `ManualBackupStorageError` codes: `document-permission`, `file-missing`, `storage`. Check the provider and allow the user to reselect or choose another destination. Do not automatically replace user files.
- If native plugin discovery fails, add `@ng-ar/manual-backup` to the existing Capacitor `includePlugins` array when using an allowlist and run `npx cap sync android`. Do not remove other plugins.

## Further reading

- [Backup Suite guide and adapter example](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md)
- [Maven 1.6.1 host integration, biometric policy and CardNest migration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-MAVEN-161-INTEGRATION.md)
- [Native library](https://github.com/actionanand/ar-dropbox-sync/tree/1.6.1)
- [Live Angular demo](https://actionanand.github.io/angular-lib-demo/)
