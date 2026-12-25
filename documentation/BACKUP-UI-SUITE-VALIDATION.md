# Backup & Restore independent-review validation

Candidate `1c9d6601ea98b9374450365f6cfa5be0706f15ae` on
`feature/backup-ui-suite`, based on reviewed remote HEAD
`3cac116c9b7ea1b3182d2348763bab62702d773b`. The [integration guide](BACKUP-UI-SUITE.md)
covers architecture, combined and standalone providers, the shared access
boundary, native host integration and publication order.

## What changed

- The combined provider exposes `BackupSuiteAccess`. One host lock retires the
  active authorization in both engines, clears browser session passwords and
  invalidates prepared files and restore tickets. Existing standalone methods
  remain available. Dataset identity changes require explicit authorization
  retirement by the host. Ordinary edits use the snapshot revision.
- Preparation and delivery check the original generation and exact file ID.
  Manual dialogs own their callbacks and artifacts, and a reactive shared gate
  disables conflicting snapshot and restore actions in both panels. Cloud
  workers and browser tabs still require independent host transaction guards.
- The native bridge checks generation before invoking Maven password mutation,
  reports file and provider errors separately from host authorization, cleans
  failed preparation, and retires document requests on cancellation and
  Activity teardown. Existing backups and saved native credentials survive
  host lock.
- The libraries share the mobile dialog viewport handler and theme tokens.
  Both password fields retain their in-field visibility toggle. The packed
  suite checks and the Android job now cover feature changes and relevant
  pull requests to `main` and `upgrade/angular-22`.

The [checksum manifest](BACKUP-UI-SUITE-SHA256SUMS) uses LF. All four archives
were built against Angular compiler 22.0.0 with Partial-Ivy. The review folder
`dist/backup-ui-hardening/packages` contains the archives, inventories and
individual checksum files. Packed READMEs matched their sources. Archive paths
and source maps were checked for development artifacts and local machine paths.

| Package | Version | Tarball bytes |
| --- | --- | ---: |
| `@ng-ar/backup-core` | 22.0.0 | 11,227 |
| `@ng-ar/dropbox-sync` | 22.3.0 | 140,506 |
| `@ng-ar/manual-backup` | 22.0.0 | 27,541 |
| `@ng-ar/backup-ui` | 22.0.0 | 33,678 |

## Workspace and packed consumers

| Check | Result |
| --- | --- |
| `npm run validate` | Production build and 161 tests in 27 files passed. 0 failed and 0 skipped. Includes 91 Dropbox, 9 manual and 6 suite tests |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Independent packed Angular 22.0.0 zoneless | Package install, public entry points, manual backup/download/restore and 9 axe scans passed. 0 axe violations |
| Independent packed Angular 22.3.3 with Zone.js | Same packed browser flow and 9 axe scans passed. 0 axe violations |
| Packed Dropbox 22.0.0 and 22.3.3 consumers | Existing Dropbox provider, compression, deduplication and transactional restore exercised independently |
| Capacitor 8.7.1 add and sync | Discovered each native bridge once with `@ng-ar/backup-ui` as the sole direct `@ng-ar` dependency |
| Packed mobile and desktop screenshots | Visually reviewed. Saved under `dist/backup-ui-hardening/packed-screens-min` and `dist/backup-ui-hardening/packed-screens-current` |

The new tests use real Manual Backup and Dropbox services with the same
adapter, including both directions of foreground exclusion. They verify shared
revocation, configuration inheritance, dismissal during preparation, route
destruction after restore enters the transaction, a late browser save chooser,
and a recoverable document-provider denial. Earlier legacy and password tests
remain in the same suite.

## Native authorization and memory boundaries

Published Maven `io.github.actionanand.ar:dropbox-sync:1.5.0` supplies the manual
credential manager and file formats. Its manual manager encodes and decodes
byte arrays and has no public file-oriented manual credential API. Cloud file
adapters and streaming transfers are separate and were kept as they were.

The bridge checks the expected native generation after waiting for its own
mutex and immediately before calling the Maven manager. Maven 1.5.0 does not
expose a host generation check at its internal write boundary. A credential
mutation already accepted by Maven can still commit after host lock. The
bridge reports committed success, while the retired UI discards the completion.
Strict revocation at the Maven commit boundary requires a reviewed upstream
API change.

The API 35 synthetic memory run processed about 8 MiB of incompressible bytes
and repeated generated JPEG receipts. It verified the decoded length and
incompressible bytes during preview. The API 35 emulator reported 2,531,956 KiB
total RAM. The values below are app-process PSS samples in KiB.

| Committed APK | Snapshot | Encoded and staged | Transferred | Decoded during preview |
| --- | ---: | ---: | ---: | ---: |
| Debug | 136,311 | 160,853 | 142,001 | 191,525 |
| R8 minified | 89,690 | 126,847 | 129,663 | 140,565 |

A separate emulator boot requested 1,536 MiB. The image raised the setting to
2,560 MiB and the synthetic media check passed at that setting. The intended
low-RAM test remains outstanding. WebView renderer
memory and peak allocation remain unmeasured. The 64 MiB staging bounds remain
capability ceilings. Buffers below the ceiling can still exceed a device's
available memory.

An already handed-off share URI or completed document write cannot be rolled
back by revoking the application session. Pending document callbacks are
retired before the library accepts later results. The system chooser may remain
visible until Android returns control.

## Android fixture and release gates

Both APKs were built from the committed archives and Maven 1.5.0 with the
local Gradle toolchain. An initial Kotlin compile staged bridge sources in an
existing Windows scratch fixture's `node_modules`. npm work ran in WSL2 and
the final Gradle build used archive contents in standalone module directories.

API 35 opened the real system document selector, the create-document chooser
and the share sheet from the committed debug APK. Back completed both document
requests with a cancel result. Share handoff was exercised through chooser
launch and dismissal. No external recipient or provider delivery was tested.
Retiring an active picker settled it as cancelled. A second request was held
until the old Activity result arrived, and the next picker completed normally.
Recreating the Activity with the picker open and with the save chooser open
each produced a fresh WebView that could complete another selection. Replacing
the fixture's private cache directory temporarily with a file produced `STORAGE`.
Preparation succeeded after restoring that directory. Full document-provider
write and third-party share delivery remain separate checks.

API 26 passed the separate headless backup, unchanged sync, preview and restore
with 135,307,605 stored bytes. That image has no System WebView provider. API 33,
34 and 36 device images were unavailable.

The exact debug and R8-minified API 35 runs passed both portable backup
directions, credential persistence, detached Dropbox restore, process recovery
and WorkManager. Both recorded native restore completion after the original
route was destroyed. The earlier intermittent cancellation was not reproduced.
The trace distinguishes review preview, dispatch and completion. The bridge
uses `CANCELLED` for an interrupted native operation and the service can also
map a cancelled waiter to that code. The historical trace did not distinguish
those paths, so the root cause is still unconfirmed.

Authorized live Dropbox testing is still required with a dedicated Dropbox
registration and isolated directory for connection, encrypted upload,
history, interrupted transfers and transactional restore. Any child app should
validate the host's PIN handling, native access generation and transaction
guards in its own storage layer. Keep publication closed pending these checks
and independent review. Hosted CI was updated locally for the next push.

## WSL2 review commands

```sh
git status --short --branch
git diff --name-status --find-renames 3cac116..HEAD
git diff --check 3cac116..HEAD
(cd dist/backup-ui-hardening/packages && sha256sum -c ../../../documentation/BACKUP-UI-SUITE-SHA256SUMS)
npm ci
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
npm exec -- node scripts/backup-packed-consumer.mjs dist
npm run fixture:dropbox-android -- --manual-suite --manual-memory --modern
```

After independent review, push the reviewed branch with:

```sh
git push origin HEAD:feature/backup-ui-suite
```
