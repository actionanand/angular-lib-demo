# Dropbox Sync implementation and validation

## Initial history recovery release check (22.2.0)

Production source `e7e7d446056fd7a5b8ea8e303753bafec20d0a91` uses the published
Maven Central `io.github.actionanand.ar:dropbox-sync:1.5.0`. The bridge records
attempted and successfully loaded history separately for the verified session.
Connectivity or native ownership becoming eligible again can re-arm a failed
initial read. A listing's own state emissions cannot schedule another read.
Explicit Refresh remains available, and concurrent first reads share the same
attempt. Maven enforces provider backoff, including for a Refresh during its
cooldown. Connection and history recovery only read remote data.

The 144,993-byte `dist/ng-ar-dropbox-sync-22.2.0.tgz` uses Angular 22.0.0 Partial-Ivy.
The LF-terminated manifest was checked in WSL2. SHA-256 is
`d216ace8bdc722e18510787a728c0fd1b740b4b2deeca2afa5d507d554011b66`.

- WSL2 `npm run validate` passed 146 tests, including 91 Dropbox Sync tests,
  and the production builds. The four independent packed Angular consumers
  passed on 22.0.0 and 22.3.4 with zoneless change detection and Zone.js.
  The production npm audit reported zero vulnerabilities. The packed README
  matched the source. The archive contains the expected peers, public type
  declarations, native plugin and notices. The pinned documentation targets
  and Maven Central listing returned HTTP 200.
- Chromium passed the eight responsive widths, light and dark themes,
  keyboard focus and three languages. Axe found zero violations in the 18
  captured states. The Angular regressions cover offline cold-start state,
  eligibility loss and recovery, late results after account replacement or
  host lock, and one automatic discovery after history loads.
- The exact debug APK passed the full API 35 fixture, with notification
  permission granted. The first listing failed with an injected network error.
  The next read-only native operation held the engine, then the observer
  recovered an empty history under the original verified session. The fixture
  counted three provider listings and zero uploads across that scenario.
  During backoff, three explicit Refresh calls produced one provider request.
  A held listing also tested host revocation and replacement-session fencing.
- The Android fixture covered discarding a preview after dispatch and before
  Angular received its ID, automatic minimization, actual Activity recreation
  during a held transfer, reopening and manual minimization, exact-ID
  cancellation, encrypted restore in both directions, interrupted reset
  recovery after process restart, and headless WorkManager backup.
- The exact API 26 headless debug fixture stored 135,307,605 bytes, skipped
  an unchanged backup and verified the restored content fingerprint. The
  emulator had no System WebView. The file test uses a synthetic disk-backed
  provider and does not exercise Dropbox SDK upload sessions.

Publication requires independent source review, hosted CI and authorized live
Dropbox validation. The synthetic fixtures inject network errors and hold
transfers on local storage. Physical-device radio changes, additional Android
API levels and live Dropbox throttling and resumable upload behavior remain open.

## Final 22.2.0 hardening review

Production source `5ba4a4f0f669fe7a6f2fcf209ed8b163ef3fdbf1` keeps npm 22.2.0
and resolves the published Maven Central `io.github.actionanand.ar:dropbox-sync:1.5.0`.
The 144,293-byte `dist/ng-ar-dropbox-sync-22.2.0.tgz` uses Angular 22.0.0
Partial-Ivy. Its LF-terminated manifest passed `sha256sum -c` in WSL2. SHA-256 is
`5a65eb80693613778e50c77e3bdbd4009d65e1e09aaa6d438e944693c2aae74e`.
The archive has 21 entries. The packed README matches the source and accompanies
the plugin, Angular entry points, type declarations and license notices.

- The Android bridge distinguishes unlisted history from a verified empty
  directory. The recovery observer performs a read-only listing, scoped to
  the verified generation, before the panel claims an automatic restore offer.
  Reconnect settles authorization within the initiating call. The observer
  leaves an already adopted verified session intact when a matching event arrives late.
- Local schedule changes and authorized disconnect work without cloud network
  eligibility. A retained scheduled retry blocks incompatible cloud operations
  and remains cancellable by exact ID. A terminal manual network failure does
  not retain that ownership.
- Submitted native dialogs transition to native progress. Minimization leaves
  native work running and can surface optional notification controls. The panel
  can reopen progress and show terminal outcomes for the current session.
  Detached restore reports remain available for explicit acknowledgement after
  route destruction. Discarded preview tickets are dismissed by exact identity.
- The production workspace build and 144 tests passed in WSL2, including 89
  Dropbox Sync tests. All four independent packed
  browser consumers passed with Angular 22.0.0 and 22.3.4, zoneless and with
  Zone.js. The production npm audit reported zero vulnerabilities. Chromium
  passed eight responsive widths, light and dark, English, Tamil and Sanskrit,
  with zero axe violations across 18 captured states.

### Synthetic file measurements

The browser fixture round-tripped the application bytes in all three cases. The
receipt application data includes base64 serialization of 1,133,673 bytes of
generated JPEGs. Peak Node RSS was 168,972 KiB for the cumulative metrics
process, excluding Chromium. This is a process measurement for this fixture.

| Fixture | Raw application | Prepared encrypted ARDS v1 | Compressed encrypted ARDS v3 | Decoded |
| --- | ---: | ---: | ---: | ---: |
| 1,800 transactions | 283,338 B | 283,395 B | 16,384 B | 283,338 B |
| 1,800 locations | 235,324 B | 235,381 B | 20,081 B | 235,324 B |
| Three JPEG receipts | 1,511,700 B | 1,511,757 B | 1,135,793 B | 1,511,700 B |

### Android stress investigation

The fixture exercises back-to-back native backup requests without a delay,
exact preview cancellation followed by another operation, route destruction
during detached restore, process restart during password reset, bidirectional
encrypted restore, and WorkManager without a WebView.

Before the final reconnect fence, two debug stress trials and one R8 trial
passed. A second R8 trial reached `reconnected`, then displayed
`Preview after reconnecting: cancelled`. Android did not report the earlier
foreground-service exception during that trial. The new regression reproduces
how a matching late authorization event can invalidate an already adopted
session and interrupt the next preview. The bridge now carries the verified
session ID on its authorization events and avoids rebinding during connect.

The exact final package built in an independent Capacitor 8.7.1 project with
the Maven Central facade, core and crypto modules at 1.5.0. On API 35 with
System WebView 124.0.6367.219, two debug and two R8-minified trials all passed,
including the WorkManager verification. The final runs recorded no
foreground-service startup crash. The original Android service lifecycle crash
remains unconfirmed as an upstream defect. The smoke script now retains a
sanitized foreground-start failure category even if Android has killed the app.

The exact final debug APK passed the API 26 headless native file test. It stored
135,307,605 bytes, verified unchanged sync produced no extra upload, and
transactionally restored the original content fingerprint. This crosses the
128 MiB stored threshold using synthetic disk storage. The API 26 image had no
System WebView. API 33, 34 and 36 images were unavailable. The API 35 fixture
passed with notification permission ungranted. The full Android permission,
channel and radio-policy matrix and Activity recreation during a live transfer
remain open. Route replacement and process restart are covered separately.

The publication gate remains closed pending final source review, hosted CI
and authorized live provider validation. In particular, the synthetic remote
cannot verify SDK upload-session offsets, throttling, provider backoff, lost
completion responses or duplicate prevention after a real Dropbox commit.

## Background transfers release candidate (22.2.0)

The candidate uses source commit `efeb3edf2c2a059f8af02c02b5fd79fab328b0be`.
Gradle resolved the published Maven Central `dropbox-sync`, `sync-core` and
`sync-crypto` modules at 1.5.0. The bridge delegates detached work, operation IDs,
progress, network eligibility, cancellation and verified result handling to the
facade. The [integration guide](DROPBOX-SYNC-BACKGROUND-TRANSFERS.md) describes
notification opt-in, host authorization, compression and the native file path.

The 138,679-byte `dist/ng-ar-dropbox-sync-22.2.0.tgz` was built with Angular
22.0.0 Partial-Ivy in an isolated Linux filesystem checkout using WSL2 and Node
24.16.0. `sha256sum -c` verified the LF-terminated manifest. SHA-256 is
`74dee72891f465cce9936ba088efcf1056771dea83927b77e4fcc36e12d2e2e2`.

- `npm run validate` passed production builds and 125 tests, including 70 for
  Dropbox Sync. The production npm audit reported zero vulnerabilities.
- Four independent Chromium consumers passed against the exact tarball, using
  Angular 22.0.0 and 22.3.4 with both zoneless change detection and Zone.js.
- Responsive Chromium checks passed at eight widths with light and dark themes
  and English, Tamil and Sanskrit. Axe reported zero violations across 18 scanned
  states. Native progress and permission UI were also checked using a mocked
  Android transport. Real Android keyboard and notification behavior remain open.
- An independent Capacitor 8.7.1 consumer built debug and R8-minified release
  APKs from the exact tarball. Both launched on API 35 with WebView
  124.0.6367.219. Before the reconnect fix, both variants reported cancellation
  while reconnecting the native account. A regression reproduced the same error
  when an old session snapshot arrived before the authorization event. A first
  correction allowed reconnect to return, but a redundant authorization refresh
  could still reject the next action as busy. The final correction reads the
  current native state within reconnect, including when the authorization
  generation changes during the read. The corrected debug and R8-minified APKs
  each passed the full API 35 fixture, including bidirectional encrypted restore, reset recovery
  after process restart and a verified WorkManager backup without a WebView.
  In a separate initial debug run Android logged a new
  foreground service start while the previous service was being brought down,
  then raised `ForegroundServiceDidNotStartInTimeException` in the Maven
  `BackupTransferService`. That crash did not recur in the final two runs.
  Its cause remains unconfirmed. Hosted CI now attempts both variants even when
  the first one fails.
- Separate headless API 26 and API 35 tests each stored 135,307,605 bytes, skipped a second
  upload for an unchanged fingerprint, and transactionally restored the exact
  synthetic content fingerprint. The adapter represents empty local state with
  a nonblank fingerprint so it satisfies the same restore guard as a real host.
  The tests use a disk-backed synthetic provider and run without a WebView. The
  API 26 system image had no installed System WebView, so Angular execution on
  API 26 remains unverified. API 33, 34 and 36 runtime tests were unavailable.
- An earlier standalone API 35 WorkManager attempt ran without a WebView. The scheduler
  reported worker success after about three seconds, but the fixture's combined
  new-file and last-verified assertion did not pass within 60 seconds.
- The compression check round-tripped 1,800 synthetic transactions. The stored
  encrypted payload fell from 283,395 bytes to 16,384 bytes. JPEG receipts,
  bounded peak memory and large provider-side transfer behavior remain unverified.

| API 35 fixture operation | Debug | R8-minified |
| --- | ---: | ---: |
| Interrupted reset confirmation | 5,073 ms | 1,402 ms |
| Recovery envelope preparation | 2,477 ms | 713 ms |
| Synthetic recovery upload | 9 ms | 5 ms |
| Recovery verification | 2,436 ms | 634 ms |
| Cached state refresh after interruption | 28 ms | 2 ms |
| Verified WorkManager backup after enqueue | 8,040 ms | 3,008 ms |

The publication gate remains closed. It requires passing hosted Android tests
and authorized live Dropbox testing with a dedicated test registration and an
isolated backup directory. In particular, synthetic file storage cannot verify
Dropbox upload sessions, confirmed offsets, lost final responses, provider
retry-after, throttling or duplicate prevention after a real commit. Live
credentials and production Dropbox data were outside this validation.

## Native operation dispatch hardening

The focused regression reproduced three late dispatches at the reviewed baseline
`e42034e2a45223c9ad113ed3ac36214ea3597bd1`. Cancelling while Capacitor privacy
verification was pending still submitted password creation, rotation and reset
confirmation. The existing current-head unlock stopped before dispatch.

The transport now checks cancellation before dispatch and after asynchronous
preparation, including bridge privacy checks. The Android bridge verifies the
JavaScript session against the current Maven connection generation. Account
changes and host lock invalidate in-flight preparation. Preview, discovery and
current-head unlock have request-specific cancellation. Submitted mutations
return their actual result, and their dialogs explain that leaving may allow the
request to continue. A dialog cancellation does not cancel a WorkManager job.
Automatic native offers come from the facade's read-only connection check.
The facade records deliberate dismissal against the exact file and connection.
An interrupted unlock and an explicit latest-backup comparison remain available.

The package remains `@ng-ar/dropbox-sync@22.1.0` and the bridge consumes the
published Maven Central `io.github.actionanand.ar:dropbox-sync:1.4.1` artifact.
The approved protocol and compression sources are unchanged.

The final source commit is `5bc4a1be7eb3432604a462da2fe56395513d9673`. The
128,520-byte archive `dist/ng-ar-dropbox-sync-22.1.0.tgz` uses Angular 22.0.0
Partial-Ivy. Its SHA-256 is
`9ee6abb25c23f4d8ff96e7a12cc4bdb35a41b41d569d62d2d9f6fe75c8340e28`.
The LF-terminated manifest is verified with `sha256sum -c` in WSL2.

- `npm run validate` passed all production builds and 118 tests. Dropbox Sync
  passed 63 tests, including 13 new regressions for dispatch, ownership,
  submitted outcomes and native offer handling.
- Independent Angular 22.0.0 and 22.3.3 consumers verified the exact tarball with
  zoneless change detection and explicit Zone.js. Tests confirmed encrypted
  compression, deduplication and byte-exact restore.
- Chrome passed at 320, 360, 375, 390, 430, 768, 1024 and 1440 px. The dialog
  checks covered English, Tamil and Sanskrit. Axe reported zero violations in
  the scanned component states.
- Production npm audit reported zero vulnerabilities. Logs and screenshots are
  in `dist/dropbox-sync-native-final/`.

The API 35 Capacitor fixture checks rejection of stale native sessions,
suppression of automatic restore for a synchronized dataset, and cancellation
of a suspended native preview. It also aborts the JavaScript owner immediately
after dispatching a native restore and requires the call to succeed and the
expected data to commit. The independent Capacitor consumer installed the exact
archive above and built both debug and R8-minified release APKs. Both passed
serially on API 35, including bidirectional encrypted restore, reset recovery
after process recreation and WorkManager backup without an active WebView.
The final run is recorded in `certified-android-build.log`,
`certified-android-api35-debug.log` and `certified-android-api35-release.log`.

API 26 remains unverified because the available environment lacks a supported
WebView. The [reviewed baseline's hosted Android workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/51371077597)
passed. Hosted validation for this local follow-up and authorized live Dropbox
OAuth and backup/restore checks with an isolated test account remain release
gates.

## 22.1.0 release hardening

The hardened source is `7791c490ad208c5f2fdf277d634daf56a2d250ce`, based on reviewed
commit `49e51648638b2c721392f91f0dbb22fd0fef2f7a`. The npm version remains 22.1.0 and
the Android bridge uses published Maven Central 1.4.1. The independently reviewed
compression and encryption source files are unchanged.

- Dialogs own their pending work and reviews. Browser preview and unlock use abort
  signals, and the Android bridge cancels only the matching preview or unlock
  coroutine. Delayed results are discarded by owner and session. Recreation can
  retry an interrupted automatic prompt. Deliberate dismissal leaves manual Review
  latest backup available.
- Current-head verification checks the exact backup before remembering the browser
  credential. Historical credentials remain temporary. Backup-only Android hosts
  unlock and continue the requested backup without a restore preview. Native password
  creation lets the Maven facade perform its initial backup when eligible.
- Settings retain consent only for the exact retention draft and verified session.
  Errors appear in their originating dialogs. Consumed restore, conflict and reset
  reviews require fresh confirmation. A browser adapter that resolves a committed
  transaction remains successful if cancellation arrives during completion. Native
  committed outcomes remain the authority for native transactions.

### Candidate artifact and browser validation

- `npm ci`, `npm run validate`, the isolated Partial-Ivy build on Angular 22.0.0,
  the production npm audit and `git diff --check` passed. Workspace validation ran
  105 tests, including 50 in Dropbox Sync and 13 regressions added in this pass.
- `dist/ng-ar-dropbox-sync-22.1.0.tgz` is 124,965 bytes. SHA-256
  `74c2c3758b294c3d2bbde4cc6880398822b736bb86d7366c366c662427d0dbaa`.
  The LF-terminated manifest passed `sha256sum -c` in WSL2.
- Independent Angular 22.0.0 and 22.3.3 consumers each installed that exact archive
  and verified encrypted compression, deduplication and byte-exact restore with
  both zoneless change detection and explicit Zone.js.
- Chrome passed the eight widths from 320 to 1440 px. English, Tamil and Sanskrit
  were exercised in settings, password setup, unlock and restore review. Axe found
  zero WCAG A/AA violations in 17 captured component states. Screenshots and
  validation logs are in `dist/dropbox-sync-hardening/`. A 320 × 420 px password
  dialog remained scrollable with its confirmation action reachable. The API 35
  emulator's actual Android keyboard reduced Chrome's visual viewport from 628 px
  to 272 px. The dialog remained above the keyboard and scrollable, and Android
  Back hid the keyboard. See `android-soft-keyboard.png` in the same directory.
- Compression measurements reproduced 283,395 to 16,384 stored bytes (5.8%) for
  transactions and 235,381 to 20,081 stored bytes (8.5%) for locations, with
  byte-exact restore for both synthetic datasets.

### Android fixture and CI

The independent Capacitor fixture installed the SHA-256-matched archive above and
built with Maven Central 1.4.1. Both API 35 APKs passed serially on WebView
124.0.6367.219. This includes scoped cancellation while a native download was
suspended, transactional restore and rollback, both directions of compressed
encrypted restore, process termination with renewed password-reset review, and a
WorkManager backup without a WebView. The release APK was minified by R8. Both
logs contain `DROPBOX_RESTART_REQUIRED`, `DROPBOX_FIXTURE_PASS` and
`DROPBOX_WORKER_PASS`.

| API 35 operation | Debug | Minified |
| --- | ---: | ---: |
| Startup through both interoperability directions | 29.49 s | 11.53 s |
| Confirm reset through the injected interruption | 4.284 s | 1.509 s |
| Confirm reset after process recreation | 2.179 s | 813 ms |

The first offline build encountered missing files in the cached Android SDK and
Gradle dependencies. The successful build restored the official SDK files in the
temporary fixture and fetched the missing Gradle artifacts from their repositories.

API 26 remains unverified. The fresh Google APIs image stopped at boot with a
missing `encryptionkey.img`. The prior image that booted reported Chrome
69.0.3497.100 and emitted no Angular fixture startup marker. No supported provider
was available for this pass. Google ended Chrome updates for Oreo after version 138.
[Angular browser compatibility](https://angular.dev/reference/versions#browser-support) ·
[Chromium Android support notice](https://groups.google.com/a/chromium.org/g/chromium-dev/c/vEZz0721rUY/m/pUIgqXxNBQAJ)

The [hosted API 35 workflow for the reviewed baseline](https://github.com/actionanand/angular-lib-demo/actions/runs/51351542722)
passed both matrix trials. Hosted CI for the hardening commit is pending
independent review. Authorized live Dropbox OAuth, reconnect and backup/restore
tests with an isolated test account and directory remain publication gates.

## 22.1.0 review candidate

The standalone panel uses responsive settings, password and restore dialogs. Settings
keep a draft schedule until Save. Restore opens an exact-revision review with the
host's summary and permitted actions. Read-only hosts can inspect backups without
exposing write controls. English, Tamil and Sanskrit strings, Lucide icons and the
scoped Premium Green and host theme options ship in the package. See the
[npm README](../projects/dropbox-sync/README.md) for setup, password policy,
theme variables, peer dependencies and Capacitor registration.

The browser keeps its verified current password in memory for the active account.
Historical passwords are scoped to the selected review. Refresh, repeated tab
visibility changes and remounting the panel in the same provider scope leave the
user's schedule intact. The service owns foreground scheduling and pauses it while
the document is hidden. A host lock, logout or authorization loss should call
`setHostAccess(false)`. The native host still controls database and WorkManager
eligibility. Browser writes remain append-only. Fixed-name replacement, retention
pruning and forgotten-password reset are available only through eligible Android
registrations and their existing reviews.

`compressionEnabled` defaults to false and controls new writes. Restoration reads
raw, ARDS v1/v2, ARGZ v1 and ARDS v3 independently of that option. The browser stores
and verifies the existing Dropbox content hash over the on-disk bytes. For v3 it
authenticates the entire encrypted envelope before bounded decompression. The
optional `maxDecodedBackupBytes` limits the resulting payload separately from
`maximumBytes`. Capacitor uses the published Maven 1.4.1 implementation and checks
the compression and size options against the native host registration. See the
[CardNest phase-two guide](DROPBOX-SYNC-CARDNEST-MIGRATION.md) for isolated test setup,
lifecycle changes and the existing `.cnbak` manual backup workflow.

### Measured payload sizes

The synthetic transactions and location fixtures are JSON. Each compressed result
was restored and compared byte for byte with its input.

| Dataset | Original bytes | Encrypted ARDS v1 bytes | Compressed and encrypted ARDS v3 bytes | v3 share of v1 stored size |
| --- | ---: | ---: | ---: | ---: |
| Transactions | 283,338 | 283,395 | 16,384 | 5.8% |
| Location records | 235,324 | 235,381 | 20,081 | 8.5% |

Run `node scripts/dropbox-compression-metrics.mjs` to reproduce the measurements.
Application data and file structure determine compression ratios.

### Package and independent consumers

- Archive `dist/ng-ar-dropbox-sync-22.1.0.tgz` is 117,907 bytes. SHA-256
  `57d15e3df4e7528993df954936efdea207c8e1b93d3f7e28b01d69af1ea92ca9`.
- The isolated library build used Angular 22.0.0 and Partial-Ivy.
  An independent Angular 22.0.0 consumer installed that archive and verified an
  encrypted compressed backup and byte-exact transactional restore in Chrome.
  Changing the write compression setting left unchanged data deduplicated.
- An independent Capacitor 8 consumer installed the same archive and built a
  debug APK and an optimized minified release APK against Maven Central 1.4.1.
- The Android fixture checks both directions using the same synthetic notes schema.
  It restores browser-created ARDS v3 through Maven and Maven-created ARDS v3
  through the library's browser implementation. Each path verifies the exact
  application data after the transaction.

### Browser and workspace checks

Chrome exercised 320, 360, 375, 390, 430, 768, 1024 and 1440 px widths, settings
Save and Cancel, keyboard focus restoration, language switching, password visibility
and validation, an incorrect unlock attempt, an exact historical restore, pending
upload abandonment, a network failure and cancellation. The historical restore
left the current credential usable. The reconnect test exposed a journal
reconciliation bug that suppressed the first comparison after reconnect. The
service now offers the verified head once per connection after discovery.
The eight captured component states had zero violations in the axe WCAG A/AA scan.
Screenshots and raw logs are in `dist/dropbox-sync-review/`. These browser viewports
reproduce narrow layouts. Mobile soft-keyboard behavior and screen-reader use
remain physical-device checks.

The production demo has a 3.46 kB stylesheet for this route and compiles under the
configured error limit. It emits the existing 2 kB component budget warning.
`npm run validate` passed all production builds and 91 tests, including 36 in
Dropbox Sync. A subsequent 37-test Dropbox Sync run also passed the new native
retention checkbox regression. It measured a 19 × 19 px checkbox and verified
activation through its label with a target at least 44 px high. The TypeScript
library check, lockfile dry run and `git diff --check` passed. The
production-dependency npm audit reported zero vulnerabilities.

### Android fixture results

Both API 35 APKs built from the candidate checksum ran serially and reached
`DROPBOX_RESTART_REQUIRED`, `DROPBOX_FIXTURE_PASS` and `DROPBOX_WORKER_PASS`.
They covered compressed and encrypted restore in both directions, guarded
replace and merge, stale local and remote revisions, rollback, password
rotation, interrupted reset after process termination, renewed review and a
WorkManager backup without a WebView. The preceding local repeat also passed
both APK modes. Hosted CI for this branch is pending the review push.

| Local API 35 checkpoint | Debug | Minified |
| --- | ---: | ---: |
| First startup marker to verified bidirectional restore | 32.66 s | 11.65 s |
| First startup marker to restart checkpoint | 37.15 s | 13.26 s |
| Initial reset review | 17 ms | 15 ms |
| Recovery-copy envelope creation | 2.259 s | 798 ms |
| Recovery-copy upload to synthetic SQLite remote | 6 ms | 4 ms |
| Recovery-copy verification | 2.122 s | 746 ms |
| Confirm through the injected interruption | 4.447 s | 1.577 s |
| Confirm after process recreation and renewed review | 2.540 s | 891 ms |

The official Google APIs image had an active Chrome 69.0.3497.100 WebView. It
installed and launched the APK on API 26 and emitted no fixture startup marker. API 26
browser/Capacitor end-to-end coverage remains unverified on a supported WebView.

### Publication gates

Use a dedicated Dropbox test app and a dedicated test account with the registered
web redirect and Android callback scheme. Set a unique isolated test directory
such as `/cardnest-managed-test-backups`. Use synthetic data and confirm the
connected account and directory before enabling the native retention or reset tests.
Verify OAuth redirect and reconnect, bidirectional backup and restore, remote
revision changes and revoked access on physical devices. Verify Android scheduling
with the host database locked and after process death. Approve a separate release
decision when authorized tests and independent review are complete.

## Android smoke timeout investigation

The [successful workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/49100854452)
reached the first restart checkpoint in about 121 seconds in debug and 40 seconds in the
minified release. In the [documentation-only workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/49101853041),
both attempts timed out in debug at the same reset screen, after about 134 and 139 seconds.
The original runner used one UI polling budget for startup, all prior scenarios and the
first reset. Its last screen covered review, encrypted recovery upload and verification,
the injected deletion interruption, cached-state refresh, and the remote revision update.
The original logs cannot locate the delay within that screen.

The synthetic fixture now timestamps those operations in `DropboxFixture` logcat
markers. The runner saves the allowlisted trace for each APK and uploads it for each
hosted trial. The trace contains event names and elapsed times. It excludes bridge payloads,
account and session IDs, passwords, backup contents and UI hierarchies. Host diagnostics
report fixed failure categories. The first process has separate startup, prepared snapshot,
restore, interoperability, review, confirmation and restart checkpoints. Cold recovery
and WorkManager have their own deadlines. The first process also has a 360-second overall
deadline. Cold recovery and WorkManager each default to 180 seconds. Each can be configured
with the corresponding `DROPBOX_TIMEOUT_*` environment variable between 15 and 600 seconds.
Timing summaries pair start and completion markers and report unfinished work on a timeout.

Password setup in the fixture runs with scheduling off and restores the manual schedule
before the explicit encrypted backup. This removes a redundant encrypted upload and
verification while retaining explicit backup, unlock, rotation, guarded restore, verified
recovery-before-deletion, renewed review and WorkManager coverage. The npm and Maven
package code is unchanged. Continue to keep the publication gate closed pending
authorized live Dropbox validation, and leave optional browser destructive operations off.

Both [initial instrumented CI trials](https://github.com/actionanand/angular-lib-demo/actions/runs/49104614094)
passed the full sequence in both APKs. These times come from the device's monotonic clock.

| Operation | Debug range | Minified range |
| --- | ---: | ---: |
| Fixture JavaScript start to first restart checkpoint | 53.19–62.41 s | 12.85–14.42 s |
| Fixture JavaScript start through guarded restores and rotation | 44.89–53.73 s | 9.89–11.18 s |
| Initial reset review | 9–18 ms | 5–7 ms |
| Confirm reset through the injected interruption and cached refresh | 5.15–5.19 s | 1.53–1.70 s |
| Synthetic recovery upload | 3–5 ms | 2 ms |
| Cached recovery-state bridge call | 16–17 ms | 1 ms |
| Remote revision modification | 3 ms | 2 ms |

The measured delays were in CPU-heavy backup and restore work, including the native
recovery envelope encryption and verification that uses 600,000 PBKDF2 iterations,
combined with the original watchdog timing every preceding test under one variable
polling budget. The measured review, SQLite upload and interrupted-deletion return path
completed promptly. These traces show no stalled coroutine, database write or bridge callback.
The exact operation in progress at the old timeout is still unknown because neither old
attempt had these markers.

Both trials in the [second consecutive passing workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/49105294348)
again passed in debug and optimized minified mode. Both APKs in each trial confirmed
encrypted backups and transactional restores in both directions, handled process
termination and renewed password reset, and verified a WorkManager upload without a WebView.
The workflow retained both trials' logcat traces and timing summaries.

| Initial reset operation | Debug range | Minified range |
| --- | ---: | ---: |
| Review | 10–16 ms | 4–6 ms |
| Recovery snapshot and JSON encoding | <1 ms each | <1 ms each |
| PBKDF2 and envelope encryption | 2.66–3.02 s | 0.77–0.91 s |
| Recovery upload to synthetic SQLite remote | 3–4 ms | 1–3 ms |
| Download and verify the encrypted recovery copy | 2.58–3.02 s | 0.76–0.95 s |
| Injected deletion failure | 0–1 ms | <1 ms |
| Cached recovery-state refresh | 17–21 ms | 0–1 ms |
| Confirm reset through expected response | 5.30–6.10 s | 1.54–1.88 s |
| Change the remote revision | 3 ms | 2 ms |
| Persist the process-restart marker | 2–3 ms | 1–2 ms |
| Confirm after process recreation and renewed review | 2.42–3.40 s | 0.80–1.00 s |

Encryption and verification together accounted for about 99% of initial confirmation time.
The fixture brackets these operations at the adapter and synthetic remote boundaries.
The Maven 1.2.1 implementation, including key derivation, verification and recovery
guards, is unchanged. The local debug trace also measured 2.52 seconds for encryption
and 2.76 seconds for verification within a 5.47-second confirmation.

The official Google APIs API 26 x86_64 revision 16 image booted with an active
Chrome 69.0.3497.100 WebView. It installed and launched the debug APK, but the Angular
fixture emitted no startup marker within 30 seconds. The existing API 26 image has
WebView 58 installed and no active provider. Neither image supplies a supported runtime
for the Angular 22 fixture. [Angular browser support policy](https://angular.dev/reference/versions#browser-support)

The separate Android workflow dependency commit updated checkout, Node setup, Java setup
and artifact upload to releases using Node 24. The Android setup and emulator runner
were already on Node 24. The production build and all 85 Chromium tests passed.
Repacking with Angular 22.0.0 Partial-Ivy reproduced the same 96,883-byte npm archive
and SHA-256 `5f2580dc9c16a8fee2b2be22ee37ebfa21945be973753b6ecee9d7c906c20d85`.

## Final hardening release candidate

- Browser restore records the verified remote head only after the adapter's guarded transaction
  commits. A latest replacement can sync with zero new uploads when its serialized data matches.
  A historical replacement or merge keeps the current verified head as the comparison point so
  divergent local data can become a new append-only backup. An unresolved upload remains in the
  journal and continues to block upload, including keep-local, until it can be reconciled. Adapter
  replace and merge capabilities are enforced by the service.
- Android uses the Maven facade's state and password-reset flows to publish session-scoped cached
  snapshots. Backup history, verification timestamps, password status and dirty or recovery flags
  follow native activity without a new listing on each event. An ordinary refresh within a
  verified session does not invoke the facade's connection refresh, which clears preview tickets.
  New activities and authorization transitions acquire a new opaque session ID. The facade still
  checks the actual binding, local data and remote revision before applying restore.
- After confirm or resume fails, the service reads the cached native recovery state and retains
  the original error. The next review identifies the affected files and whether the reset
  requires a verified recovery copy. The password policy response is accepted only for the
  input revision and session that requested it. The settings UI shows restore and conflict
  details and disables incompatible commands during reset.
- The independent Android fixture installs the npm archive. Its original preview-only adapter
  and stale-snapshot checks are retained. A second adapter uses SQLite for local notes and the
  synthetic remote, with an actual guarded write and rollback. The smoke script starts the
  fixture, terminates its process during a persisted reset, relaunches it for renewed review,
  and launches a separate native Activity to verify a WorkManager backup without a WebView.
- The cross-runtime scenario sends encrypted backups through the shared synthetic remote and
  verifies committed restores in both directions using the same multilingual JSON schema.
  The browser implementation runs in a separate service instance inside the fixture WebView.
  Independent Chrome consumer tests cover the packed browser service separately.

Browser fixed-name replacement, pruning, and forgotten-password reset remain outside this
candidate's scope. Linux and Windows can check the exact archive with `sha256sum` or
`Get-FileHash -Algorithm SHA256`. Commit `918aee8` changed only a line ending in the fixture
HTML, as verified with `git show --ignore-space-at-eol 918aee8`. The new fixture HTML is all LF.

The final Angular 22.0.0 Partial-Ivy archive contains 20 entries and is 96,883 bytes.
Its SHA-256 is `5f2580dc9c16a8fee2b2be22ee37ebfa21945be973753b6ecee9d7c906c20d85`.
The production build and 85 Chromium tests passed across 11 targets, including 30 Dropbox
tests and the existing 55 workspace tests.
The full and runtime npm audits reported zero vulnerabilities. The production demo passed
desktop and mobile restore and conflict checks, and all four light/dark axe WCAG A/AA scans
reported zero violations.

The exact local archive passed Node imports without a DOM and browser connect, backup and
restore in three independent consumers. They used Angular 22.0.0 zoneless, Angular
22.3.3 with explicit Zone.js, and Ionic Angular 8 with Angular 22.3.3.

The [API 35 workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/49100854452)
passed separately for debug and optimized minified APKs built with AGP 9.3.1, Gradle 9.5.0,
Kotlin 2.4.20 and JDK 21. Each run reached the forced process restart, completed the
renewed reset, and verified a WorkManager upload from an Activity without a WebView. The
local API 35 debug run against the exact Windows-packed artifact reached the same markers.
The final debug APK installed at API 26, where `dumpsys webviewupdate` showed no active
provider and Capacitor reported that a supported WebView was required. The
[hosted web workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/49100854488)
also passed.

### Publication blockers

Live OAuth authorization, cancellation and account switching with real Dropbox credentials,
plus scheduled backup and reset interruption against the real provider, require an authorized
isolated registration. The synthetic test does not certify these provider-specific behaviors.
Android API 26 also requires a supported, active System WebView for runtime validation. See the
[isolated live test procedure](../projects/dropbox-sync/README.md#authorized-live-dropbox-validation)
before scheduling a live run. Optional browser feature parity is independent of those validation
requirements. Continue to leave the three disabled browser operations off.

## Publication hardening

- Android authorization callbacks now refresh Angular state, and the bridge disposes its event subscriptions. Native commands require a verified, opaque session ID. Activity resume and reconnect invalidate old review objects and session identifiers. A cold state request lets the upstream facade recover its pending OAuth marker.
- The bridge rejects mismatches in app key, enabled state, namespace, directory, prefix, extension, protection, initial size and retention policy. The Maven facade governs effective preferences and native password policy. The prepared-snapshot bridge caps incoming data at 64 MiB and also checks the facade's current capacity. Hosts with large native snapshots can avoid the JavaScript bridge.
- Browser writes use per-account and per-dataset Web Locks and a versioned non-secret receipt journal. A listing+receipt match is insufficient until a revision-pinned download verifies the bytes. The browser can adopt a verified lost-response upload only when the rest of the listing still matches the reviewed set. Explicit abandonment is permitted only for an unchanged listing without the pending path. Restore and keep-local recheck the reviewed listing and local revision. Failed refreshes hide stale history.
- Android settings expose schedule, network, password setup/unlock/rotation, rule validation, verified progress and prepared-source status. Host opt-ins govern native restore and reset. Native review tickets are Activity-scoped and account-bound. Restore invokes the host's native transaction guard through the original facade. Reset reuses the Maven review and recovery journal, including a re-review when remote files change. Both settings UI toggles must agree with the native preference policy before offering size or retention edits.
- The reference fixture and CI build live under `projects/dropbox-sync/testing/android`, `scripts/dropbox-android-fixture.mjs` and `.github/workflows/dropbox-sync-android.yml`. It installs the tarball in an independent Capacitor project and checks configuration, prepared staging, native verification and restore-ticket dismissal with synthetic data. The notes demo can produce a competing remote backup for review.
- Browser fixed-name replacement, pruning and forgotten-password reset are still disabled. The web implementation remains append-only. It cannot lock across independent devices or guarantee background execution. The original publication gate still applies.

The sections below record the first implementation at `7791460`. The hardening run results and new archive fingerprint are listed at the end.

## Architecture

`@ng-ar/dropbox-sync` is an Angular 22 library with standalone settings UI and a signal-based service. The service loads the browser Dropbox API transport on web and invokes the Capacitor bridge on Android. It reports a configuration error if an Android WebView lacks the plugin. The demo uses an instance-local simulated account and notes adapter. The package can be imported without a DOM and the browser consumer only needs the Capacitor JavaScript runtime.

The generic host boundary uses a revision, a logical fingerprint and a Blob. Schema validation and preview belong to the host. The host restore guard compares the local revision within its write transaction. Android hosts register the upstream facade and native adapter in Application initialization so prepared snapshots can be used by WorkManager without relying on JavaScript.

The Android dependency is `io.github.actionanand.ar:dropbox-sync:1.2.1`. Maven Central returned the POMs for the facade, core, crypto and Compose at 1.2.1. The facade POM lists the core dependency at compile scope and crypto at runtime scope. The Angular package does not include Compose. The test vectors are attributed to [AR Dropbox Sync's Apache-2.0 protocol tests](https://github.com/actionanand/ar-dropbox-sync).

## Platform coverage

| Feature | Browser and PWA | Capacitor Android |
| --- | --- | --- |
| OAuth and verified account | PKCE and short-lived tokens in memory | Facade OAuth and Activity resume |
| Backup listing and manual sync | Dropbox HTTP API, cursor validation and verified revision-pinned reads | Facade listing, comparison and upload |
| Backup mutations | Append-only history and explicitly reviewed keep-local action | Facade configuration and conflict detection; native host resolves review tickets |
| Passwords | ARDS v1 writes, v1/v2 reads, rotation to a new verified copy | Facade create, unlock and rotation |
| Restore | Explicit preview and revision-guarded host transaction | Native host owns preview, consent and guarded restore |
| Scheduling | Visible online tab, daily or weekly; no reliable browser Wi-Fi distinction | Facade WorkManager; requires native registration and current data |
| Forgotten-password reset | Unavailable | Native host may use facade review and recovery; bridge exposure is pending |
| Retention | Existing history preserved; fixed-name replacement and pruning unavailable | Configure through the native facade |
| Snapshot transfer | Bounded Blob, maximum 64 MiB including envelope | Bounded chunks to private files and PreparedSnapshotStore; native host owns durable revision fence |
| Native iOS | Unsupported | Unsupported |

The settings panel covers account context, backup actions, history, restore confirmation, browser password and rotation, errors, and host/system/light/dark palettes. Schedule and native password operations are headless APIs. Complete native recovery UI, richer transfer byte progress, and preference editors are follow-up work. The notes demo covers CRUD, backup, restore and theming. Conflict setup, live OAuth, interrupted native work and destructive recovery require a host or dedicated manual fixture.

## Security and compatibility

- Dropbox account tokens and backup passwords are never persisted by the browser library. OAuth state and PKCE verifiers are single-use and expire. The browser accepts a registered same-origin redirect and permits localhost secure contexts.
- Uploads create unique paths and verify the receipt and downloaded bytes. Browser code never overwrites or removes remote files. An interrupted upload can leave a new visible file; the next session requires explicit review rather than assuming synchronization succeeded.
- The browser enforces envelope size and authenticates every ARDS record before returning any plaintext to the host. JVM fixtures exercise the browser readers. A browser-to-device and device-to-browser restore was not executed.
- Native prepared staging requires the latest revision to be marked by the host and checks size and hash before handing bytes to the native store. Separate database and staging stores need the dirty-before-write and startup reconciliation contract in the package README.
- Existing nine library versions and their release files are outside this change. The workspace registry, TS aliases, pack script, test/build scripts, and demo navigation register the tenth library.
- CardNest's existing theme signal and local data exports can be adapted without changing its manual `.cnbak` format. CardNest needs a consistent snapshot transaction, a durable native revision fence before DB writes, a guarded restore transaction, and an app-specific Dropbox registration.
- Capacitor can log call arguments before dispatch. The Angular bridge asks the native plugin to verify that effective logging is disabled before sending credentials or snapshot bytes. The regression uses a logging bridge and confirms that no sensitive operation is called.

The source is under `projects/dropbox-sync`. The demo route lives under `projects/ngx-testing-app/src/app/pages/library-demos`. The complete tracked change list is available with `git diff --name-status 6af3664..HEAD` on the feature branch.

## Local validation and release

Production workspace and archive validation use `npm run validate` and `npm run pack:libs -- dropbox-sync`. The normal demo uses a lazy route and the transport chunks load on demand. See the validation results below before treating the package as a publication candidate.

- Baseline build and all 55 baseline Chrome tests passed on Node.js 24.24.0 before source changes. The final production build and 68 Chrome tests passed across 11 targets, including 13 Dropbox Sync tests.
- The demo restored a sample backup at 1440×1000 and 390×844. The open dialog inherited a system theme change. Four axe WCAG A/AA scans covered the two viewports in light and dark mode and reported zero violations.
- The full-workspace and production-only npm audits reported zero vulnerabilities. `git diff --check` passed.
- The demo initial bundle went from 337.40 kB to 338.49 kB. The lazy Dropbox demo is 88.50 kB raw. Its web and Android transport chunks are 6.23 kB and 2.43 kB raw, respectively.
- `dist/ng-ar-dropbox-sync-22.0.0.tgz` is 59,543 bytes. SHA-256 is `08716e4477a8671fe202e4fb10183fb080b4e40e233092203ec8f2e63fecebbc`. The 16 entries include Partial-Ivy bundles compiled with Angular 22.0.0, declarations, README, license, Android Gradle and Kotlin files, manifest, consumer ProGuard rules and Capacitor discovery metadata.
- Independent consumers verified the archive integrity recorded in their npm lockfiles. Packed connect, backup and restore passed in Chrome on plain Angular 22.0.0 zoneless, Angular 22.3.3 with explicit Zone.js, and Ionic Angular 8 on Angular 22.3.3. These used the simulated transport. Each consumer imported the package from Node with Angular's compiler and without a `window`.
- A fresh Capacitor 8.7.1 project discovered the plugin from the tarball via `cap sync android`. Gradle's resolved dependency tree contains the Maven Central facade, core and crypto modules at 1.2.1. The fixture used compile SDK 36, minSdk 26, JDK 21, Kotlin 2.4.20, Gradle 8.14.3 and AGP 8.13.0. Both `:app:assembleDebug` and minified `:app:assembleRelease` passed. Both merged manifests contain the SDK callback Activity and the synthetic app-key scheme. R8 warned about parsing Kotlin 2.4 metadata on AGP 8.13.0. The unsigned minified build has no runtime certification; verify the release variant on the upstream-supported AGP/R8 toolchain.
- On the API 35 emulator, the installed debug fixture passed the bridge privacy check, connected using the native synthetic provider, rejected a stale revision, staged a hash-verified snapshot and completed a verified native upload. The API 26 emulator installed and launched the APK, but Capacitor displayed “This app requires a WebView to work,” so the bridge smoke test could not run there.
- Live Dropbox authorization and account behavior, native worker execution with the WebView process closed, process-recreation recovery, real device password workflows, damaged transfers, and cross-device restore remain unvalidated. Keep the package unpublished until the intended release scope and these gaps have been reviewed.

For a WSL2 release review, use these commands from the Angular workspace.

```sh
cd /mnt/c/AR_Files/code/libraries/angular-lib-demo
npm ci
npm run validate
npm run pack:libs -- dropbox-sync
tar -tf dist/ng-ar-dropbox-sync-22.0.0.tgz
sha256sum dist/ng-ar-dropbox-sync-22.0.0.tgz
```

After resolving the remaining validation and feature gaps and obtaining release approval, the publication command is `npm publish ./dist/ng-ar-dropbox-sync-22.0.0.tgz --access public --tag angular-22`.

## Hardening validation

| Check | Result |
| --- | --- |
| `npm run validate` | 75 tests passed in Chromium across 11 targets on Node.js 24, including 20 Dropbox tests and the original 55 workspace tests. |
| Packaged Angular and Ionic | The final archive passed Node imports without a DOM plus connect, backup and restore in Angular 22.0.0 zoneless, Angular 22.3.3 with Zone.js and Ionic Angular 8 on Angular 22.3.3. |
| Desktop and mobile demo | Backup, deletion, restore, competing-history review and light/dark UI passed at 1440×1000 and 390×844. All four axe WCAG A/AA scans reported zero violations. |
| Dependency and whitespace audit | Full and runtime npm audits reported zero vulnerabilities; `git diff --check` passed. |
| Maven and Capacitor | Capacitor 8.7.1 discovered the tarball. Its Android inputs are byte-identical in the final archive and the tested Android build. Gradle resolved the three Maven 1.2.1 modules. AGP 8.13 built debug and minified variants. |
| Optimized Android release | AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20 and JDK 21 built the optimized minified APK without the legacy R8 Kotlin metadata warnings. The isolated debug-signed release passed the API 35 smoke test. |
| Synthetic API 35 smoke | The fixture rejected a mismatched configuration and stale source revision, accepted bounded and verified staging, performed a verified native backup, prepared a restore ticket and rejected reuse after dismissal. |
| API 26 | The APK installed. The emulator had WebView 58 installed and no active WebView provider. Capacitor stopped before launching the fixture. Use an API 26 image with a supported WebView or a suitably updated device for this check. |
| Protocol interoperability | The released Kotlin 1.2.1 codec decoded a Web Crypto ARDS v1 snapshot and Web Crypto decoded the Kotlin result using the same multilingual notes schema. This is codec-level validation. |

The demo begins at 338.49 kB raw. The Dropbox demo grows from 88.50 kB to 116.05 kB raw after the additional panels and bridge contracts. Its transport chunks remain lazy.

The updated `dist/ng-ar-dropbox-sync-22.0.0.tgz` is **89,658 bytes**. SHA-256 is `6b700286585ac4db551d9d546fd2e6713e5ac14dd979599bf2321353380b03d4`. Angular 22.0.0 partial-compiler metadata, Android files and upstream license notices are present. The npm version remains 22.0.0.

The hosted workflow builds and exercises the synthetic APK. Its build path can be reproduced with `npm run fixture:dropbox-android -- --modern` followed by `bash scripts/dropbox-android-smoke.sh /path/to/app-release.apk` against a ready API 35 emulator. The fixture signs its test release with a debug key; host production signing remains separate.

**Keep the publication gate.** Browser pruning, fixed-name replacement and forgotten-password reset are disabled. There is no live OAuth, real account-switch, process-recreation or closed-WebView WorkManager result in this run. There is no device-level cross-platform restore or end-to-end destructive native reset result. The Android restore fixture checks an upstream guarded review and dismissal, while a consuming native adapter must still provide and validate its real write transaction. Live tests require a separately authorized registration and directory.
