# Backup and Restore suite

The [synthetic demo routes](../projects/ngx-testing-app/src/app/pages/library-demos/backup-suite-demo.ts)
include a combined encrypted-restore example at `/backup-restore/encrypted`.

## Package boundaries

`@ng-ar/backup-core` owns the existing browser wire codec, compression, password
policy and generic snapshot and transaction contracts. It performs no Dropbox
authentication or document handling.

`@ng-ar/dropbox-sync` owns cloud synchronization and its existing Capacitor
adapter. The public `DropboxSyncPanel` remains available from this package for
22.x consumers. Backup UI reuses that component and the original service.

`@ng-ar/manual-backup` owns offline credential state, exact preparation and
restore tickets, and save and share services. It uses backup-core on web and
the Maven 1.6.2 manual password manager on Android. Its Android document
bridge handles manual files and has no cloud scheduler or account handling.

`@ng-ar/backup-ui` composes the public engines. The combined provider passes a
single dataset adapter to both services. The host remains responsible for
validating snapshots and implementing revision checks and atomic writes inside
its restore transactions. Native hosts enforce authorization at their own
dataset boundary, including workers running without a WebView.

```text
backup-ui ──► dropbox-sync ──► backup-core
          └─► manual-backup ─► backup-core
```

## Choose a consumer configuration

| Use case | Direct suite dependency | Provider or entry point |
| --- | --- | --- |
| Ready-made manual-only UI | `ng-ar/backup-ui` | `provideBackup` with `dropbox` omitted |
| Standalone Dropbox UI | `ng-ar/dropbox-sync` | `provideDropboxSync` and `DropboxSyncPanel` |
| Combined UI | `ng-ar/backup-ui` | `provideBackup` with both engines |
| Manual custom UI | `ng-ar/manual-backup` | `provideManualBackup` and `ManualBackupService` |
| Dropbox custom UI | `ng-ar/dropbox-sync` | `ng-ar/dropbox-sync/headless` |
| Shared codec and contracts | `ng-ar/backup-core` | Browser codec and shared adapter types |

The package READMEs list non-suite peers separately. Angular panels render
in the Capacitor WebView. Jetpack Compose is a separate native interface and
its Maven module is optional for native UI projects. Browser scheduling depends
on page lifecycle. Android automatic scheduling uses native WorkManager.

## Restore policy

Each enabled engine defaults to permissive restore. Set
`requireEncryptedRestore` on the engine to require authentication before
preview and apply. Android compares the registered Dropbox host's policy
with the provider. The manual bridge fixes the policy at authorization
binding. Strict mode requires a new preview for reviews prepared under
permissive policy. Upload verification and approved password-reset recovery
retain their separate responsibilities.

## Install and migrate

1. Install `@ng-ar/backup-ui@22.3.4`, `@capacitor/core@^8` and `@lucide/angular@^1.91.0` in an Angular 22 app. The three engine dependencies install transitively at 22.3.4.
2. Register `provideBackup({ appName, adapter, namespace })`. Add `dropbox` to enable cloud sync, or set `manual: false` to run cloud-only.
3. Import `BackupRestorePanel` in a standalone component and render `<ng-ar-backup-restore />`. Pass `language`, `fallbackLanguage`, `themeMode` or translation overrides when the host provides these preferences.

Existing Dropbox applications can keep their original providers, namespace,
directory, redirect configuration, file naming and component imports. The
optional `@ng-ar/dropbox-sync/headless` entry point exposes the same service,
tokens, providers and contracts without the component code. Its symbols have
the same identity as those reexported from the root package. Browser fixed-name
replacement, destructive retention and forgotten-password reset remain native
features. Browser scheduling runs while the page is active.

`provideManualBackup` and `ManualBackupService` support custom UI. Prepare one
file with `prepare()`, retain its ID for save and share, and release it when
closing the destination dialog. `preview(file)` validates the selected data.
Use `retryPreview(originalPassword)` for a historical encrypted file and call
`restore(review.id, mode, true)` only after user confirmation. The adapter
supplies preview details and the allowed modes. Replace and merge must apply
in one host transaction and recheck the revision and authorization. Only expose
merge for schemas with defined merge semantics.

The following in-memory adapter demonstrates a single revision check for a
small notes dataset. Replace the synchronous mutation with one database
transaction in a persistent host.

```ts
import type { BackupDataAdapter } from '@ng-ar/backup-ui';

let notes = ['Sample note'];
let revision = 0;
let authorized = true; // Set by the example host's independent access control.

async function decode(bytes: Blob): Promise<string[]> {
  const data: unknown = JSON.parse(await bytes.text());
  if (!Array.isArray(data) || !data.every(note => typeof note === 'string')) {
    throw new Error('Invalid notes snapshot');
  }
  return data;
}

export const adapter: BackupDataAdapter = {
  async snapshot(signal) {
    signal.throwIfAborted();
    if (!authorized) throw new Error('Host access denied');
    const content = JSON.stringify(notes);
    return { bytes: new Blob([content]), revision: String(revision), fingerprint: content };
  },
  async preview(bytes) {
    const incoming = await decode(bytes);
    return { summary: `${incoming.length} notes`, canReplace: true, canMerge: false };
  },
  async applyRestore(bytes, mode, expected, signal) {
    const incoming = await decode(bytes);
    signal.throwIfAborted();
    if (!authorized || mode !== 'replace' || expected !== String(revision)) {
      throw new Error('Restore guard no longer holds');
    }
    notes = incoming;
    revision++;
  },
};
```

Manual passwords belong to a different namespace in the credential store from
Dropbox passwords. Browser manual passwords live in memory and are cleared on
host lock or service destruction. A refresh or a new tab requires the original
password to restore an existing encrypted file. Android stores the manual
credential with the Maven Keystore-backed vault. A password reset applies to
future files. Earlier files retain their original passwords.

## Android host registration

Use Capacitor 8, API 26 or later and a WebView supported by Angular 22. Configure
`loggingBehavior: 'none'`. If the two bridges are transitive, include their npm
names alongside the other native plugins in the host's `includePlugins` list
and run `npx cap sync android`. Both libraries resolve the same Maven artifact,
`io.github.actionanand.ar:dropbox-sync:1.6.2`. Manual-only apps need no Dropbox app
key, notification permission or scheduler. For a manual-only host, include
`@ng-ar/manual-backup` and omit the Dropbox bridge from the native allowlist.

Implement `CoordinatedManualBackupHost` on the Android `Application`, returning
the generation and original Maven `BackupAuthorization` for the unlocked dataset.
Create a `BackupAuthorizationCoordinator` per namespace. Call `authorize()` when
the host grants access and `revoke()` at the native host lock or replacement
boundary. Rotate the generation with the token and return `null` while locked.
The legacy `ManualBackupHost` interface remains supported with generation checks.
It cannot fence the actual credential commit against native host revocation. The
callback is invoked on both the main and I/O threads. Register the existing
native Dropbox adapter and OAuth callback scheme when cloud sync is enabled.
The Angular adapter supplies manual snapshots and restore transactions. The
native Dropbox adapter is still required for WorkManager outside the WebView.
Both must enforce the host's revision and authorization boundaries in the same
backing store. In a combined provider scope, call
`inject(BackupSuiteAccess).setHostAccess(false)` when the host locks, changes
its PIN, deletes all data or replaces the dataset. After the current dataset
is authorized, call `setHostAccess(true)` on that same instance. Standalone
integrations can keep calling the appropriate engine's existing method.

The combined configuration defaults `initialHostAccess` to `true`. Set it to
`false` for protected hosts. Both engines are closed when instantiated, including
headless access before any component or route mounts. Android manual hosts
should await `whenAuthorizationReady()` after service creation or a host unlock
before dispatching work. The bridge binds an opaque handle to the active native
host generation and checks it on every sensitive call and after relevant
asynchronous boundaries. JavaScript generations are local retirement counters.
They are independent of the native generation. Rotate native authorization and
retire JavaScript authorization before opening a replacement dataset.

Use a distinct stable namespace for every dataset with independent credentials.
Ordinary edits advance the snapshot revision and can stale a restore review.
The prepared backup remains an intentional point-in-time file. Host lock or
dataset replacement revokes the authorization generation and its artifacts.

The common foreground gate arbitrates dataset operations for services that
share the same adapter object and Angular root injector. Native work can start
without JavaScript. Hosts must enforce native worker exclusion and atomic
transaction guards at the dataset store, where both sides can check them.

Android save uses the system document creator. Share uses a private cache and
a read-only content URI. Unshared files are removed when released. Cache files
needed after handoff remain in platform-managed private cache so the recipient
can finish reading. The browser and legacy byte-array bridge retain the 64 MiB
stored and decoded ceilings. Set `manual.nativeFiles` to enable separate stored
and decoded limits, defaulting to 256 MiB each with an upper bound of 1 GiB. The
new transport sends ordered chunks of at most 192 KiB. Maven keeps verified
output in a native prepared handle. A selected provider document is staged in
private storage for decoding and historical-password retry. Legacy ARDS v1 keeps
its 64 MiB stored limit. The existing adapter consumes a `Blob` and may materialize
the dataset in JavaScript. Dropbox native file-backed transfers retain their own
limits and streaming behavior. Browser save may use a file picker or
a download. Browser share is available only when the platform reports file
sharing support. Native iOS is unsupported.

The manual operation ID controls cancellation. In the file-backed path it also
targets the native staging or codec coroutine. Blocked provider calls may take
time to release. Transactional restore becomes noncancellable after it enters
the host adapter, which must check its own current authorization and revision
at the actual application transaction.

For coordinated hosts, manual setup, change and reset pass the captured native
authorization to Maven's guarded overloads. Maven serializes revocation with
credential replacement. A committed result remains committed when its caller
retires.

Implement `ManualBackupBiometricHost` and/or `DropboxBiometricResetHost` to
expose an optional `BiometricResetPolicy` for the corresponding scope. Forward
the app's existing preference through `updateEnabled`. Maven presents the
strong biometric prompt and owns the one-use, expiring authorization. The
manual reset keeps its existing password rules and consent. Dropbox ties the
grant to the verified account and exact file review and still requires explicit
destructive confirmation. The documented password recovery routes remain available.

See the [22.3.4 migration guide](BACKUP-UI-SUITE-22.3.4-MIGRATION.md) and the
[existing native host integration guide](BACKUP-UI-MAVEN-161-INTEGRATION.md).
Native save reports `waiting`, `selected`, `writing`, then `committed`, `failed`
or `cancelled`. Cancellation targets the original request and only succeeds
before write dispatch. A `saved` result follows successful closure of the
document output stream. Some providers create an empty placeholder at selection
or can retain a partial output after a failed write. The library does not ask a
provider to roll it back. A detached restore result can be acknowledged by the
reopened panel within the same active authorization. Lock or dataset replacement
clears unacknowledged results.

Each browser file chooser owns a separate input and the authorization generation
at launch. Cancellation, panel destruction, opening another chooser and host
retirement discard that input. A late file from a retired chooser cannot become
a restore ticket under a newer authorization.

When a native bind fails, its result is available through `authorizationStatus()`.
The UI offers an explicit retry for denied or failed bindings. Bindings are
serialized across authorization generations and retired results are revoked.

An Android selection remains owned until its provider read settles. A cancelled
read checks authorization and cancellation between bounded chunks, closes the
stream when control returns, and delivers no restore ticket. A blocked provider
can delay releasing the slot. A write admitted for dispatch may complete after
Activity destruction. The destroyed caller receives no fabricated cancellation,
and a replacement WebView receives no replay. Verify the destination if the
original WebView disappeared before it could report the outcome.

## Legacy host formats

Use a stable logical fingerprint across both backup methods. Preserve your
published decoder and schema migrations inside the host, and keep historical
extensions on the read path. For a future CardNest integration, set the manual
output `extension` to `bkcn`, include `cnbak` in `legacyExtensions`, and pass
the host's audited `.cnbak` decoder as `legacyDecode`. The decoder receives the
selected file, an optional historical password and the cancellation signal.
It returns validated snapshot bytes or `undefined` when the shared format
should handle the file. Throw a typed backup error when a legacy file is
recognized but invalid or needs its original password. Flowra and other hosts
can use the same hook for their own historical formats. The suite contains no
app-specific parser and does not rename existing files.

## Prepare and review the packages

From the repository root in WSL2 using a supported Node version:

```sh
npm ci
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
npm run test:backup-packed -- dist
BACKUP_CAPACITOR_SYNC=1 npm run test:backup-packed -- dist
npm run fixture:dropbox-android -- --manual-suite --modern
git diff --check
git log -3 --oneline
```

The independent packed consumer resolves the exact archives from a temporary
localhost registry. Its application declares `@ng-ar/backup-ui` as its only
direct `@ng-ar` dependency. Set `BACKUP_AXE_PATH` and `BACKUP_SCREENSHOTS` to
exercise the packed components in a browser. Set `BACKUP_USE_ZONE=1` for a
Zone.js consumer and `BACKUP_ANGULAR_VERSION` to select a compatible Angular 22
release. To review the production workspace demo instead, run:

```sh
node scripts/backup-ui-browser-review.mjs dist/ngx-testing-app/browser /path/to/axe.min.js dist/backup-review-screens
```

After independent approval, the publication order is `@ng-ar/backup-core`
22.3.4, `@ng-ar/manual-backup` 22.3.4 and `@ng-ar/dropbox-sync` 22.3.4 in either
order, then `@ng-ar/backup-ui` 22.3.4. Use `angular-22` and `latest` as the future
distribution tags. Authorized live Dropbox validation in an isolated test
account and backup directory remains a release gate.

After independent review, the proposed branch push is:

```sh
git push origin HEAD:feature/backup-ui-suite
```
