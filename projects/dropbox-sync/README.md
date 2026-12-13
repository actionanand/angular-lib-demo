# @ng-ar/dropbox-sync

Standalone Angular 22 backup and restore tools for Dropbox. Includes a browser transport, a Capacitor 8 Android bridge, and a credentials-free in-memory transport.

## Install and register

```sh
npm install @ng-ar/dropbox-sync@22.0.0 @lucide/angular@^1.91.0 @capacitor/core@^8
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
  adapter: notesAdapter,
});
```

Install the providers at bootstrap or on a route. A configuration factory can use Angular `inject()`. Import `DropboxSyncPanel` into a standalone component and render `<ng-ar-dropbox-sync />`. Inject `DropboxSyncService` for custom UI, or supply `new MockDropboxTransport()` as the provider's second argument for isolated exercises.

## Dropbox registration

Create a dedicated scoped app in the Dropbox Developer Console with **App Folder** access. Enable `account_info.read`, `files.metadata.read`, `files.content.read` and `files.content.write`. Register the exact browser redirect, including any Pages subpath and final slash. The redirect must load the route that instantiates the Dropbox service. Configure your static host's routing entry point accordingly. The browser flow requires a secure context such as HTTPS or localhost.

The browser uses authorization code with S256 PKCE. Short-lived access tokens exist in memory. Only the single-use verifier and state are saved temporarily in session storage. Refresh the route after token expiration only after reconnecting. App keys can be public. Keep App Secrets and account credentials out of application assets. Set up a dedicated managed directory for the dataset. File paths are relative to the authorized App Folder.

## Data adapter and restore safety

The adapter owns the payload format. Export a consistent read transaction as a `Blob` plus its source revision and a stable logical fingerprint. The revision identifies the transaction and must change after any host write. The fingerprint identifies equivalent logical data and excludes serialization order, generated timestamps and encryption salts.

`preview` must validate schema, version, capacity and content before returning a host-language summary. `applyRestore` must compare the expected revision **inside the same transaction** that applies restore and abort on any mismatch. A host can offer merge when its adapter implements safe transactional merge. Use `AbortSignal` before starting and immediately before committing an operation.

A CardNest-style SQLite integration can wrap an existing data export and validate the version inside the restore transaction. Preserve separate manual backup files and give this integration its own namespace and file naming. If your app's current restore method has no transaction-time revision guard, add it in the host before adapting it to Sync.

Browser uploads use distinct history paths, require a matching content hash and size in the upload receipt, and verify a revision-pinned download before marking success. Comparison uses the session's verified head. After a reload or a change by another device, review the remote head and explicitly choose restore or `keepLocal`. Simultaneous devices can create separate history files. The browser never replaces or deletes remote files. Browser retention pruning, fixed-name conditional replacement, unattended scheduling, and forgotten-password cleanup are unavailable. Configure native retention and reset in the host facade. Browser cancellation stops local work and does not imply a remote request rolled back.

`setForegroundSchedule` enables daily or weekly checks in a visible, connected browser tab. It attempts at most once per eligible local calendar day during the service lifetime and keeps its optional password callback in memory. The browser can detect connectivity but does not expose a reliable Wi‑Fi or metering constraint. Set frequency to `manual` or `off` to stop the timer.

Browser snapshots are bounded to 64 MiB including the encryption envelope. The browser writes ARDS v1 and reads v1 and v2 within this bound. ARDS format compatibility is separate from host schema compatibility. The application must share identical schema, naming and fingerprint semantics before exchanging data between platforms. Protected uploads verify the existing encrypted head before creating a new backup. Rotation verifies the old password and leaves previous copies accessible with their original password. An existing password is authenticated as entered without applying a new creation policy.

## Angular with Capacitor or Ionic Angular

Install Capacitor 8 and its Android platform according to your host setup. Run `npx cap sync android`. The tarball includes the Android source directory and Capacitor discovery metadata. The bridge requires API 26+, a compatible Android and Kotlin toolchain, and a native host registered in the default process. Use the upstream Kotlin 2.4.20 reference toolchain and verify the AGP/Gradle/JDK intersection before distributing a build.

Set the Capacitor app's `minSdkVersion` to 26 or higher. For Capacitor's AGP 8 scaffold, add `classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.20'` to the host root buildscript dependencies. For AGP 9 follow the upstream Kotlin pin and built-in Kotlin setup.

The plugin depends on `io.github.actionanand.ar:dropbox-sync:1.2.1` from Maven Central, reusing its core and crypto transitively. Enable Maven Central in your Gradle repositories. If consuming the upstream JitPack artifact instead, change the native dependency in a separate build and use that source consistently. Compose is a workflow reference and is not bundled.

Provide a `DropboxSyncHost` implementation on your Android `Application`. Register one `DropboxSync` facade per namespace in `onCreate`, using that namespace in the Angular configuration. Register the same instance for the Activity and WorkManager. Configure the public app key in Android and set the `dropboxCallbackScheme` Gradle manifest placeholder to `db-<app key>`. Implement the manifest setup in the upstream Dropbox setup guide if your host overrides manifest merging. If SDK authorization state is lost after process death, restart connection.

The bridge offers connection, status, history, manual sync, cancellation, schedule, native password create/unlock/rotate, and staged snapshots. Invoke `setAndroidSchedule`, `setAndroidBackupPassword`, `rotatePassword` or `prepareAndroidSnapshot` from a host UI. The bundled Angular panel shows operations that are supported on its platform. Android restore and destructive password-reset reviews require a dedicated host-native flow using the Maven facade; the generic WebView does not apply them. iOS native support is unavailable. An Android WebView with a missing plugin reports a configuration error.

Set Capacitor `loggingBehavior: 'none'` and avoid overriding it on Android before using password or snapshot bridge calls. Capacitor can print call arguments before dispatching them to the plugin. Use the Angular service for these operations so it checks the effective native logging policy before sending any sensitive arguments.

### Headless snapshot contract

Implement a native `FileBackupDataAdapter` that can reopen the host's `PreparedSnapshotStore` when no Activity exists. Delegate `BackupUploadObserver` to `prepared.uploadObserver()`, and export with `copyCurrentTo`, checking the stage ID. For the observer contract the native adapter returns the staged source revision as its fingerprint. Expose the store through `DropboxSyncHost.preparedDropboxSnapshots`. A validated native codec owns decoding and restores, including the native revision/fingerprint guard.

Mark the store stale **before** committing a host mutation, using a unique pending revision. Only after the database commit publish the new durable revision. Reconcile any pending marker against the database's transactional revision in Application initialization before workers can export. If reconciliation is uncertain, leave the store stale. The WebView stage call only accepts a revision the native host has already marked and rechecks that revision when the upstream store publishes it. It streams bounded Base64 chunks to private cache, verifies their total size and content hash, and hands the private file to the native atomic staging API. Cache may contain an interrupted temporary file after process death until the OS evicts it. Never use cached old bytes as evidence that the latest source was backed up.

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

[AR Dropbox Sync source](https://github.com/actionanand/ar-dropbox-sync) · [Maven Central artifact](https://central.sonatype.com/artifact/io.github.actionanand.ar/dropbox-sync/1.2.1) · [Dropbox OAuth](https://docs.dropboxapi.com/dropbox-api/docs/get-started/authorization) · [Capacitor 8](https://capacitorjs.com/docs/v8/getting-started)
