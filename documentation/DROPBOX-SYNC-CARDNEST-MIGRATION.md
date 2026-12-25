# CardNest integration with Dropbox Sync 22.1

For the 22.2 candidate, start with the [background transfer migration](DROPBOX-SYNC-BACKGROUND-TRANSFERS.md).
The Android host must support API 26 or newer before including the plugin.
Keep the app's existing manual backup flow and notification permission owner.
Use native authorization checks for any detached database restore, and leave
that capability off until the host's transaction and lock behavior are validated.

Keep the browser pilot scoped to synthetic data and the existing read-only restore adapter. Adopt the
library panel and its settings, password, history, and restore dialogs before enabling native background
sync or transactional restore.

## Angular setup

Install the reviewed tarball and keep Angular 22, Capacitor 8 and Lucide as peers. Give one provider
scope ownership of the dataset for the full authorized session. Keep CardNest's SQLite adapter and theme
callback in that scope. Mount `<ng-ar-dropbox-sync />` only after the database and the host authorization
check are ready.

```ts
provideDropboxSync({
  appName: 'CardNest',
  appKey: testDropboxAppKey,
  namespace: 'cardnest-managed-test',
  directory: '/cardnest-managed-test-backups',
  prefix: 'CardNest',
  extension: 'bkcn',
  redirectUri: registeredTestRedirect,
  passwordProtection: true,
  compressionEnabled: true,
  maximumBytes: 8 * 1024 * 1024,
  maxDecodedBackupBytes: 32 * 1024 * 1024,
  theme: 'host',
  hostTheme: resolveCardNestTheme,
  adapter: cardNestDropboxAdapter,
});
```

Use the exact existing filename prefix and extension for each deployed dataset. The example size limits
need validation against synthetic CardNest payloads. Keep the production directory
`/cardnest-managed-backups` in its own configuration with a separate namespace and registration. Reserve
it for a later release decision. Retain the manual `.cnbak` import and export entry points and format.

## Host authorization

1. Remove the `!appLock.foreground()` condition from the effect that revokes authorization in
   `CardNestDropboxPage`. Let the library pause foreground scheduling when the document becomes hidden.
2. Remove the call to `setForegroundSchedule({ ...initialSchedule, frequency: 'manual' })` from
   `endAccess()`. Keep the user-selected frequency, time and weekday.
3. Separate the test-data acknowledgement from database authorization. Keep CardNest's existing PIN and
   biometric checks and adapter authorization. After successful authorization, open the library gate with
   `sync.setHostAccess(true)` and refresh or connect. Initialize the gate as closed until authorization.
4. For a real app lock, logout or database authorization loss, revoke the adapter and call
   `sync.setHostAccess(false)`. Clear CardNest's PIN input. Pay attention to provider scope if navigating
   away currently destroys the entire session, including its in-memory browser credentials.
5. Remove the pilot's duplicate backup status, scheduling, history and password UI as the corresponding
   library controls are adopted. Retain CardNest navigation, access controls and any test-only notice.

Return `canReplace: false` and `canMerge: false` from the existing browser pilot preview. Keep an explicit
rejecting write implementation as defense in depth. A future writable adapter must compare its expected
local revision and commit the restore within the same database transaction. Treat abortion before
commit as a rollback and resolve once the database has committed. Let the library own the current-head
and historical password dialogs. The latest-backup review can be reopened deliberately after dismissal,
while passwords for historical files are used only for that review.

## Android setup

Register a native Maven 1.4.1 facade and adapter through `DropboxSyncApplication` or
`DropboxSyncRegistry`. Mirror the app key, namespace, managed path, filename, protection, compression
and stored and decoded limits from Angular. Apply the native password policy in the facade. Set the
registered callback scheme and Capacitor `loggingBehavior: 'none'`, then run `npx cap sync android`.
Keep the host in charge of native access and WorkManager eligibility. A TypeScript access change governs
the service and its bridge calls. Enforce native database availability and lock requirements in the
native adapter and scheduling policy.

Browser writes are append-only. Select retention explicitly on Android and expose that setting only if
both the Angular developer flag and native host policy permit it. Leave native reset and restore
registration opt-ins disabled until CardNest has validated its transaction guards and authorized test
account in the isolated directory.

Keep native password setup and backup as separate host capabilities. The Maven facade can create the
first verified backup during password setup. A backup-only host can unlock the exact current encrypted
backup and continue the user's requested sync without granting native restore permissions.
