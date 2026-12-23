# @ng-ar/dropbox-sync

## Release candidate validation

Browser restore checks adapter capabilities in the service. After a committed replacement
of the latest backup, the journal records the verified remote head. Restoring an older
backup or merging also records the head as the comparison point, while the restored or
merged result is a local change for the next sync if its bytes differ. An unresolved
upload keeps its recovery record through restore and keep-local. If the listing changes
before that upload can be reconciled, automatic upload remains blocked. Reconnection
revalidates journal receipts against the remote listing and downloaded bytes.

Android observes synchronized state for the verified bridge session without refreshing
Dropbox on every update. The settings panel exposes pending reset recovery even when the
operation fails, with the last operation error preserved. Before approval, it displays
the reviewed files and whether a verified encrypted recovery copy of local data is required.
While a reset is pending, the panel offers resume and renewed review and hides incompatible
actions. Password creation rules come from the actual native policy. Password rotation
authenticates the existing password through the Maven facade.

### Authorized live Dropbox validation

Use a dedicated Dropbox test account and a new scoped **App Folder** registration. Restrict
access to the account or explicitly approved test users. Enable `account_info.read`,
`files.metadata.read`, `files.content.read` and `files.content.write`. Register the
exact same-origin HTTPS browser callback selected by the harness, for example
`https://sync-test.example.org/dropbox-callback`. Configure Angular with that
`redirectUri`, the registration's public App Key, a fixture-only namespace and a new
dedicated directory such as `/dropbox-sync-e2e-run-20261213`. The Android test build
must use the same App Key, isolated directory and naming identity, plus the callback
manifest placeholder `db-<app-key>`. Keep OAuth credentials and backup passwords out
of configuration files and disable Capacitor bridge logging.

Install the packed library in both test consumers and use only synthetic data. First
verify connect, cancellation and reconnect in each runtime. Record the exact App Folder
and managed paths, then back up and restore in each direction. On Android also
test returning from the OAuth callback after a process restart and run a scheduled
backup with the WebView closed. Enable native reset only in that isolated test host.
Review the exact files before authorizing any destructive step. Confirm recovery remains
available after interruption and that unrelated paths survive. Revoke test credentials and
remove the isolated directory when the run is complete.

Standalone Angular 22 backup and restore tools for Dropbox. Includes a browser transport, a Capacitor 8 Android bridge, and a credentials-free in-memory transport.

## Install and register

```sh
npm install @ng-ar/dropbox-sync@22.1.0 @lucide/angular@^1.91.0 @capacitor/core@^8
```

Use the package tarball in place of the registry package when reviewing an unpublished build. A browser app needs no Android SDK or native project.

```ts
import { provideDropboxSync } from '@ng-ar/dropbox-sync';

export const dropboxProviders = provideDropboxSync({
  appName: 'Notes',
  namespace: 'notes-v1',
  appKey: environment.dropboxAppKey,
  directory: '/notes-v1',
  prefix: 'Notes',
  redirectUri: 'https://example.org/apps/notes/settings',
  passwordProtection: true,
  compressionEnabled: true,
  maximumBytes: 8 * 1024 * 1024,
  maxDecodedBackupBytes: 32 * 1024 * 1024,
  adapter: notesAdapter,
});
```

Install the providers at bootstrap or on a route. A configuration factory can use Angular `inject()`. Import `DropboxSyncPanel` into a standalone component and render `<ng-ar-dropbox-sync />`. The panel gear opens a modal with schedule, password and connection controls. Install the `@angular/core` and `@angular/common` 22.x peers alongside Lucide and Capacitor. Inject `DropboxSyncService` for custom UI, or supply `new MockDropboxTransport()` as the provider's second argument for isolated exercises.

Pass `{ memoryJournal: true }` as the optional third provider argument to exercise pending-upload reconciliation with an injected transport. This journal shares the browser checks and keeps receipts in the service instance instead of writing them to persistent storage.

## Dropbox registration

Create a dedicated scoped app in the Dropbox Developer Console with **App Folder** access. Enable `account_info.read`, `files.metadata.read`, `files.content.read` and `files.content.write`. Register the exact browser redirect, including any Pages subpath and final slash. The redirect must load the route that instantiates the Dropbox service. Configure your static host's routing entry point accordingly. The browser flow requires a secure context such as HTTPS or localhost.

The browser uses authorization code with S256 PKCE. Short-lived access tokens exist in memory. Only the single-use verifier and state are saved temporarily in session storage. Refresh the route after token expiration only after reconnecting. App keys can be public. Keep App Secrets and account credentials out of application assets. Set up a dedicated managed directory for the dataset. File paths are relative to the authorized App Folder.

## Data adapter and restore safety

The adapter owns the payload format. Export a consistent read transaction as a `Blob` plus its source revision and a stable logical fingerprint. The revision identifies the transaction and must change after any host write. The fingerprint identifies equivalent logical data and excludes serialization order, generated timestamps and encryption salts.

`preview` must validate schema, version, capacity and content before returning a host-language summary. `applyRestore` must compare the expected revision **inside the same transaction** that applies restore and abort on any mismatch. A host can offer merge when its adapter implements safe transactional merge. Use `AbortSignal` before starting and immediately before committing an operation.

A CardNest-style SQLite integration can wrap an existing data export and validate the version inside the restore transaction. Preserve separate manual backup files and give this integration its own namespace and file naming. If your app's current restore method has no transaction-time revision guard, add it in the host before adapting it to Sync.

Browser uploads use distinct history paths and verify the exact revision-pinned bytes before marking success. The journal stores scoped remote listing and receipt metadata under a SHA-256-derived key for the verified account, app key, namespace and dataset. It stores no tokens, passwords, plaintext snapshots or host fingerprints. Verification re-reads the Dropbox bytes before accepting a persisted receipt. A lost response can reconcile only when the listed upload matches its expected path, size and hash and every other reviewed entry is unchanged. The UI can explicitly abandon an unresolved upload whose path is absent and whose original listing is unchanged.

Web Locks serialize mutations by this library within the same origin. Uploads require that capability. Separate browsers or devices can create separate history files; listing checks before and after upload detect competing history when visible. Confirm keep-local with a fresh local revision and remote listing. Restore also rechecks its full reviewed listing and relies on the host's transaction guard for local concurrency. Failed history refreshes hide stale entries. Cancellation stops local work and does not imply a remote request rolled back.

The browser never replaces or deletes remote files. Browser retention pruning, fixed-name conditional replacement, unattended scheduling and forgotten-password cleanup are unavailable. Requests for browser pruning settings fail closed. Android retention and password reset use the Maven facade.

`setForegroundSchedule` enables daily or weekly checks in a visible, connected browser tab. It attempts at most once per eligible local calendar day during the service lifetime. The panel uses the service's account-scoped password in memory. Existing custom UI can still pass an optional callback. The browser can detect connectivity but does not expose a reliable Wi‑Fi or metering constraint. Set frequency to `manual` or `off` to stop the timer.

The connection discovers the latest backup and can offer a review. Restore requires explicit confirmation and a host transaction. Browser passwords stay in memory for the lifetime of the verified account and service instance. Android uses the native saved password by default. A manually selected historical backup can be retried with its original password without replacing the current credential. This retry does not apply password-creation rules. Rotation leaves older copies accessible under their original password. Configure browser creation with `passwordPolicy` including minimum and maximum length, required character classes and optional weak-password screening. Android creation follows the registered Maven facade's policy.

`compressionEnabled` defaults to `false`. The browser writes raw or ARDS v1 by default and writes ARGZ v1 or ARDS v3 with compression enabled. Readers recognize raw, ARDS v1/v2, ARGZ v1 and ARDS v3 regardless of the write setting. Compression precedes encryption. Use compatible Web Crypto and Compression Streams implementations in browser deployments. The original application bytes are delivered only after the entire envelope and frame have been checked. The host's format, backup extension and logical fingerprint remain the input to its existing adapter.

`maximumBytes` bounds the stored object including its envelope. `maxDecodedBackupBytes` bounds the decoded application payload and maps to the same named Maven option. The browser caps both at 64 MiB when omitted. For compressed backups, choose a decoded limit that accommodates the original data independently of the stored limit. Configure both limits explicitly when coordinating browser and Android deployments.

### Host access and visibility

Provide a service at a scope that lives as long as the authorized dataset session. Recreating the panel within that scope preserves the schedule and any verified browser password. A hidden tab pauses foreground execution and a visible tab can resume eligible checks. Use `setHostAccess(false)` on a real app lock, logout or host authorization revocation. The service cancels work, clears browser credentials and invalidates its review. After the host has reauthorized access, call `setHostAccess(true)` and reconnect or refresh. The native host remains responsible for enforcing its own lock and worker policy. Do not use document visibility as a substitute for application lock or database authorization.

Use **Review latest backup** to authenticate and compare the current cloud backup after dismissing the automatic prompt. Historical passwords are temporary. Cancelling a dialog discards its review without interrupting unrelated scheduled work. A restore adapter must reject cancellation before committing and resolve once its transaction commits. Choose **Review again** after a consumed or failed review. Native retention requires fresh consent for the exact count and connected session.

## Angular with Capacitor or Ionic Angular

Install Capacitor 8 and its Android platform according to your host setup. Run `npx cap sync android`. The tarball includes the Android source directory and Capacitor discovery metadata. The bridge requires API 26+, a compatible Android and Kotlin toolchain, and a native host registered in the default process. Use the upstream Kotlin 2.4.20 reference toolchain and verify the AGP/Gradle/JDK intersection before distributing a build.

Set the Capacitor app's `minSdkVersion` to 26 or higher. For Capacitor's AGP 8 scaffold, add `classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.20'` to the host root buildscript dependencies. For AGP 9 follow the upstream Kotlin pin and built-in Kotlin setup.

The plugin depends on `io.github.actionanand.ar:dropbox-sync:1.4.1` from Maven Central, reusing its core and crypto transitively. Enable Maven Central in Gradle. Compose is a workflow reference and is not bundled.

Register one `DropboxSync` facade per namespace in Android `Application.onCreate`. Extend `DropboxSyncApplication` and call `dropboxRegistry.register(facade, preparedStore)`, or delegate `DropboxSyncHost` to `DropboxSyncRegistry` if you already have an application base class. Register the same instance for the Activity and WorkManager. Configure the public app key in Android and set the `dropboxCallbackScheme` Gradle manifest placeholder to `db-<app key>`. The panel refreshes after native authorization returns. If the SDK loses in-flight OAuth state on process death, restart connection.

The bridge checks Angular's namespace, app key, enabled state, normalized Dropbox directory, filename prefix and extension, password protection, compression, stored and decoded size limits, and initial retention parameters against the native facade. Match the native config exactly, including `ards` if you rely on the Angular default extension. The native facade owns effective preferences, schedule, retention rules and password policy. Angular's browser defaults are separate. Android emits short-lived opaque session IDs, rotates them on lifecycle transitions and rejects commands from prior sessions. If your native host performs its own account switching, refresh through the Angular service before exposing actions again.

The bridge offers connection, status, history, manual sync, cancellation, schedule, password create/unlock/rotate, staged snapshots and native review commands. The `androidAction` API includes comparison and keep-local, restore preview and confirmation, automatic restore offers, password validation and reset, pending upload recovery and backup preferences. Angular receives opaque tickets. The upstream objects and reset journal stay native. Backup size and retention controls require both the Angular visibility flag and native permission. Transfer progress and prepared-upload status are available as signals.

Restore and reset are opt-in on the native registration using `allowRestore` and `allowPasswordReset`. Restore writes through your native adapter, whose guard must run inside its write transaction. The settings panel honors replace and merge capabilities from the native preview. Password reset displays the reviewed account and exact paths before an explicit confirmation; the upstream facade handles recovery-copy verification, deletion scope and retry safety. On changed remote history, review the files again. The generic bridge cannot safely transact writes into a JavaScript-only adapter while the WebView is closed. An Android WebView with a missing plugin reports a configuration error. There is no native iOS implementation.

Set Capacitor `loggingBehavior: 'none'` and avoid overriding it on Android before using password or snapshot bridge calls. Capacitor can print call arguments before dispatching them to the plugin. Use the Angular service for these operations so it checks the effective native logging policy before sending any sensitive arguments.

### Headless snapshot contract

Implement a native `FileBackupDataAdapter` that can reopen the host's `PreparedSnapshotStore` when no Activity exists. Delegate `BackupUploadObserver` to `prepared.uploadObserver()`, and export with `copyCurrentTo`, checking the stage ID. For the observer contract the native adapter returns the staged source revision as its fingerprint. Expose the store through `DropboxSyncHost.preparedDropboxSnapshots`. A validated native codec owns decoding and restores, including the native revision/fingerprint guard.

Mark the store stale **before** committing a host mutation, using a unique pending revision. Only after the database commit publish the new durable revision. Reconcile any pending marker against the database's transactional revision in Application initialization before workers can export. If reconciliation is uncertain, leave the store stale. The WebView stage call accepts a revision the native host has marked and rechecks that revision when the upstream store publishes it. It transfers at most 64 MiB, subject to the configured native limit, in independently bounded chunks to private cache, verifies total size and content hash, and hands the file to native staging. A native adapter can stage larger private files directly using the Maven store and its own capacity policy. Cache may contain an interrupted temporary file after process death until the OS evicts it.

For the isolated reference app, run `npm run pack:libs -- dropbox-sync` and then `npm run fixture:dropbox-android` with JDK 21 and Android SDK 36. This creates a throwaway Capacitor project and builds debug and minified release variants. Launch its debug APK on a device with a compatible System WebView. The page shows `DROPBOX_FIXTURE_PASS` after the synthetic checks. This fixture uses no Dropbox registration or real data.

## Theme and languages

Set `theme` to `host` (default), `system`, `light` or `dark`. A host can provide `hostTheme: () => themeService.theme() === 'DARK' ? 'dark' : themeService.theme() === 'LIGHT' ? 'light' : 'system'`. Only the visual palette reacts to these changes. Override per instance with `[themeMode]` or CSS properties on the panel or its ancestor. Native modal dialogs remain descendants of the themed panel even in the browser top layer.

```css
.account-settings ng-ar-dropbox-sync {
  --ng-ar-ds-primary: var(--ion-color-primary, #28684e);
  --ng-ar-ds-primary-contrast: var(--ion-color-primary-contrast, #fff);
  --ng-ar-ds-radius: 14px;
}
```

Plain Angular and Capacitor apps can point the same properties at their own CSS tokens. Put component-level colors on a specific panel for independently themed instances. Key tokens include `--ng-ar-ds-primary-hover`, `--ng-ar-ds-primary-soft`, `--ng-ar-ds-background`, `--ng-ar-ds-surface`, `--ng-ar-ds-secondary-surface`, `--ng-ar-ds-text`, `--ng-ar-ds-muted`, `--ng-ar-ds-border`, `--ng-ar-ds-focus`, `--ng-ar-ds-danger`, `--ng-ar-ds-shadow`, `--ng-ar-ds-font`, `--ng-ar-ds-space`, `--ng-ar-ds-control-radius`, `--ng-ar-ds-control-height`, `--ng-ar-ds-dialog-width` and `--ng-ar-ds-icon-size`. The bundled icon components come from Lucide.

Supply `[language]` as a reactive language code. Built-ins cover English, Tamil and Sanskrit. `[fallbackLanguage]` defaults to English, and `[translations]` overrides individual messages. The host supplies localized restore summaries.

## Troubleshooting and references

- A configuration error on Android usually means the plugin or host registration is missing, or the manifest scheme and app key disagree.
- An invalid backup can indicate a size limit, a mismatched schema, an unsupported encryption version or an unverified receipt. Recheck the original file before considering recovery.
- A conflict requires fresh review. Keep the existing files while diagnosing an ambiguous upload or interrupted operation.

[AR Dropbox Sync 1.4.1 protocol](https://github.com/actionanand/ar-dropbox-sync/blob/1.4.1/documentation/BACKUP-PROTOCOL.md) · [Maven Central artifact](https://central.sonatype.com/artifact/io.github.actionanand.ar/dropbox-sync/1.4.1) · [Dropbox OAuth](https://docs.dropboxapi.com/dropbox-api/docs/get-started/authorization) · [Capacitor 8](https://capacitorjs.com/docs/v8/getting-started)
