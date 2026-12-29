# Backup Suite with published Maven 1.6.1

The 22.3.3 Angular patch keeps the same Maven dependency and host
registration. Manual Backup observes credential completion, and Dropbox
observes current native operation state, so a busy check can clear while the
same dialog remains open. Continue to forward the application's native
biometric preference and revoke authorization at the host lifecycle boundary.
[22.3.3 migration guide](BACKUP-UI-SUITE-22.3.3-MIGRATION.md)

Both Capacitor Android bridges resolve
`io.github.actionanand.ar:dropbox-sync:1.6.1` from Maven Central. The
native engine brings `sync-core` and `sync-crypto` at the same version.
JitPack also publishes the version under `com.github.actionanand.ar-dropbox-sync`.
Use one coordinate family in the application. `dropbox-sync-compose` is
available to applications building a native Jetpack Compose interface.
The Angular panels run in the Capacitor WebView using the headless Maven engine.

Use Android API 26 or newer, an Angular-supported WebView and Capacitor 8.
The reference fixture uses compile SDK 36, Gradle 9.5, AGP 9.3.1, Kotlin
2.4.20, and JVM bytecode 17 for the bridge. Run both debug and minified builds.

## Android registration

For Dropbox, implement `DropboxSyncHost` or inherit
`DropboxSyncApplication` and register the dataset in `Application.onCreate`.
Use a `FileBackupDataAdapter<T>` for large datasets. Call the Maven
`RestoreGuard` inside the host's transaction before mutating application data.
See the [adapter contract and protocol](https://github.com/actionanand/ar-dropbox-sync/blob/1.6.1/documentation/FILE-BACKUPS.md).

```kotlin
val config = DropboxSyncConfig(
    appName = "Notes",
    appKey = BuildConfig.DROPBOX_APP_KEY,
    storageNamespace = "notes",
    managedDirectory = "/notes-backups",
    backupFilePrefix = "Notes",
    backupFileExtension = "ards",
    passwordProtectionEnabled = true,
    compressionEnabled = true,
    requireEncryptedRestore = true,
)
val sync = DropboxSync.initialize(applicationContext, config, notesFileAdapter)
dropboxRegistry.register(sync, allowRestore = true)
```

Register the application in the manifest and route the authorization callback
with the same public App Key. Register the HTTPS redirect URI for browser
hosts separately. Use [the Dropbox OAuth setup](../projects/dropbox-sync/README.md#capacitor-android-quick-start)
for required scopes, runtime theme and components. Native WorkManager owns
automatic backup when Android runs without the WebView.

Set the same namespace, App Key, folder, prefix, extension, write protection,
compression, limits, retention and restore policy in the Angular provider.
`provideNativeDropboxSync` uses the registered Android adapter.
`provideDropboxSync` supplies the browser adapter where web is supported.
Under strict mode Angular confirms the registered Maven policy before
opening the bridge session. The native plugin also checks the policy on
each request. A mismatch or a plugin missing the strict policy handshake
returns `configuration`.

For manual backup, register `CoordinatedManualBackupHost` on the
application and return the same captured `BackupAuthorization` generation
until a genuine host lock, logout, or dataset replacement. At authorization
binding the bridge fixes the strict restore option on the granted session
and then uses it when constructing `ManualBackupPasswordConfig` through
Maven. The host adapter still validates application data and checks its
revision and authorization inside the final transaction. Follow the
[manual registration and adapter examples](../projects/manual-backup/README.md#operations-and-custom-ui).

Use Capacitor `loggingBehavior: 'none'` and `npx cap sync android`.
Keep JavaScript accounts, session tokens and exact review handles scoped
to the owning route. Maven authenticates protected data and the bridge
retains file ownership, generation checks and cancellation. Existing native
biometric host policies remain the authority for reset authorization.

## Limits and comparison behavior

For Manual Backup, opt into `nativeFiles` and set separate stored and
decoded limits when the defaults are unsuitable. The bridge stages and
reads bounded chunks and retains native prepared handles for save and share.
The legacy byte-array path has a 64 MiB stored and decoded limit. Native
Dropbox large-file restore uses the registered file adapter and the host's
Maven limits. A size limit covers the stored envelope, including framing.

Both engines default to permissive restore. Strict policy requires actual
authenticated ARDS v1–v3 data. Existing historical encrypted backups can still
be opened with their original password. Review provenance survives the
facade creating a new engine for apply. The shared browser codec enforces
the browser requirement and never runs a custom legacy decoder under strict
policy. Upload-receipt checks and reviewed reset recovery retain their
separate purposes.

## CardNest compatibility boundary

CardNest can configure both engines with `passwordProtection: true`,
`requireEncryptedRestore: true` and `compressionEnabled: true`.
Use `extension: 'bkcn'` and `manual.restoreExtensions: ['bkcn']`.
The host owns filename migration, native Dropbox registration, transactional
SQLite adapters, receipts, PIN access and biometric preferences. Removal
of the host's API 24/25 path and its historical `.cnbak` decoder belongs
to the later CardNest task. Keep the production minimum unchanged until the
host approves an API 26 migration. Historical device-bound card master keys
remain excluded.

## Published native identity

The 1.6.1 release tag resolves to `668cb7d1fe9bfaabaecf9e47da8afdd49dc42f31`.

[native release](https://github.com/actionanand/ar-dropbox-sync/releases/tag/1.6.1)
· [Maven Central](https://central.sonatype.com/artifact/io.github.actionanand.ar/dropbox-sync/1.6.1)
· [JitPack](https://jitpack.io/#actionanand/ar-dropbox-sync)

| Module | Maven Central SHA-256 | JitPack SHA-256 |
| --- | --- | --- |
| `sync-core` | `a36ec2e91659f847270d6f2e58f6fe31724fd9f8962dfc7cc2874d8860f13fa2` | `946e163f09d1f01808db425ae701e7f3412053fcf591a5ac4f3278ed07fc55e6` |
| `sync-crypto` | `3911dc784fb2b48b9fbc58464b11777eb2cb653b1d3cb7341afc357322065860` | `f9d1215dcb6f8a14082eabe0f0187c8803eddee95e90cf73b6a00224608777c0` |
| `dropbox-sync` | `b26ea6ee9bef1bab1365c61ee3ea7ca4890815110318932117e1d2c1f200e653` | `b26ea6ee9bef1bab1365c61ee3ea7ca4890815110318932117e1d2c1f200e653` |
| `dropbox-sync-compose` | `011234a899df4b4bd3e62da4197affde2cbb41e6d8cbc8260916a5ceabca50bb` | `011234a899df4b4bd3e62da4197affde2cbb41e6d8cbc8260916a5ceabca50bb` |

The packed Android fixture checks the resolved binary group, version, archive
type and SHA-256 on both bridge compile classpaths and the app's debug and
release runtime classpaths.
