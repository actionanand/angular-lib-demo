# Migrate Backup Suite from 22.3.1 to 22.3.2

## Existing consumers

Install the same top-level suite package at 22.3.2 after release. A combined
application declares `@ng-ar/backup-ui` as its only direct suite dependency.
Its three engines resolve at exactly 22.3.2. A Dropbox-only app can keep
`@ng-ar/dropbox-sync` and its existing panel or headless imports. A manual
custom UI can keep `@ng-ar/manual-backup`. See the [selection table](BACKUP-UI-SUITE.md#choose-a-consumer-configuration)
and package READMEs for Angular, Capacitor and Lucide peers.

Retain the existing dataset adapter, namespace, paths, OAuth callback,
authorization provider and biometric preferences. Upgrade Android to the
matching published Maven 1.6.1 and run `npx cap sync android`. Use
[the Maven integration guide](BACKUP-UI-MAVEN-161-INTEGRATION.md) for host
registration. Browser scheduling still follows page lifecycle. Android
scheduling still uses native WorkManager.

## Optional stricter configuration

Leave `requireEncryptedRestore` omitted for existing raw, ARGZ and ARDS
compatibility. For an encrypted-only dataset set the option to `true` in
each engine you enable. For native Dropbox, set it in the registered Maven
configuration as well. Configure `passwordProtection: true` separately if
new backups must be encrypted. Keep `compressionEnabled: true` for
compressed writes. Use the original password when opening an older ARDS
archive. Recreate any existing review after changing the policy.

```ts
export const backupProviders = provideBackup({
  appName: 'Private notes', namespace: 'private-notes', adapter: notesAdapter,
  extension: 'notes', initialHostAccess: false,
  manual: {
    passwordProtection: true, requireEncryptedRestore: true, compressionEnabled: true,
    restoreExtensions: ['notes'], nativeFiles: {},
  },
  dropbox: {
    appKey: 'YOUR_PUBLIC_APP_KEY', directory: '/notes-backups',
    redirectUri: 'https://example.org/settings',
    passwordProtection: true, requireEncryptedRestore: true, compressionEnabled: true,
  },
});
```

Import `provideBackup` and `BackupSuiteAccess` from `@ng-ar/backup-ui`.
After a successful native or browser host authorization, call
`BackupSuiteAccess.setHostAccess(true)`. On lock, revoke the original
native generation and set Angular host access to false. The example's
`notesAdapter` is the [shared transactional adapter contract](BACKUP-UI-SUITE.md#install-and-migrate).
For manual-only UI, omit `dropbox`. For custom Dropbox or manual UI use the
engine README's provider and render an explicit preview before confirmation.

`restoreExtensions` controls selection hints and validates filename metadata
on preparation, picker saves and import. A default output uses `ards` when
it is allowed and the first configured extension otherwise. Choose a matching
extension or custom filename if you override the default. An allowed filename
still has to pass content validation. If the host tightens restore policy
during an asynchronous preview or apply, the engine requires current
authenticated-review provenance before giving data to the host adapter. A native Dropbox
policy mismatch or stale bridge reports `configuration`. Plaintext in a
strict restore reports `invalid-backup`. Unsupported versions and failed
password or integrity checks use the existing typed errors.

## CardNest handoff

Use the configured `.bkcn` extension and a matching manual restore allowlist
after publication. The application owns its SQLite adapters, review guards,
receipt handling and native authorization. Keep the production minimum SDK,
existing data and device-bound secrets under the host's migration policy.
The subsequent integration will decide API 24/25 support and historical file
removal separately.
