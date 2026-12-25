# Backup & Restore security and release-boundary validation

Production candidate `03ef29bb59146a15fc19a4c40028279010cc3c23` on
`feature/backup-ui-suite`, based on reviewed remote HEAD
`d087b60f097e76b119ab8bbb45fc6d23852263e4`. The package versions and Maven
dependency 1.5.0 are unchanged.

## Authorization and irreversible operations

- The Android manual bridge issues an opaque handle for an authorized namespace
  and the current native generation. The JavaScript engine obtains it before
  accepting sensitive operations. Each operation holds its original handle across
  snapshot and file preparation, dispatch, the document picker and the relevant
  native waits. The handle is distinct from the JavaScript generation counter.
  Lock retires the JavaScript handle. The host must retire the native generation
  on lock or dataset replacement and use a fresh identity when authorizing again.
- A combined provider can set `initialHostAccess: false` to close both engines
  before the first component, transport operation or snapshot. The usual default
  remains open. Standalone consumers keep their existing access configuration.
- A native save reports waiting for a destination, selection, provider write,
  and a terminal result. An exact cancel returns the native request owner's
  acknowledgment. The write stage rejects cancellation. The bridge checks access
  before opening the provider output and reports success after closing it.
  A document provider may retain a placeholder or partial data after its own
  failure. The library does not report that data as a successful save.
- A manual restore that finishes after the route is destroyed can be consumed by
  a reopened panel within the same authorization. Lock or dataset replacement
  clears the saved outcome and the panel's status, errors and credential fields.

The published Maven manager's internal credential mutex and irreversible
`Os.rename` boundary cannot be safely fenced by the bridge alone. The
[upstream proposal](MANUAL-BACKUP-MAVEN-BOUNDARIES.md) specifies how to
linearize host revocation and credential commit, preserves existing binary
signatures, and covers typed commit outcomes and concurrency tests. It also
records the missing file-oriented manual credential-manager API. Maven itself
was only inspected.

## Candidate archives

All four archives use Partial-Ivy with the Angular 22.0.0 compiler. The
[SHA-256 manifest](BACKUP-UI-SUITE-SHA256SUMS) uses LF. Exact checksums,
package inventories and README comparisons passed. The review artifacts are
under `dist/backup-ui-security/approved/packages`.

| Package | Version | Tarball bytes |
| --- | --- | ---: |
| `@ng-ar/backup-core` | 22.0.0 | 11,308 |
| `@ng-ar/dropbox-sync` | 22.3.0 | 140,727 |
| `@ng-ar/manual-backup` | 22.0.0 | 31,139 |
| `@ng-ar/backup-ui` | 22.0.0 | 35,084 |

## Validation

npm, Node.js and Angular work ran in WSL2 using Linux dependencies. Android
Gradle used the exact native assets extracted into isolated module directories.

| Check | Result |
| --- | --- |
| `npm run validate` | Production build and 166 workspace tests in 28 files passed. 0 failed and 0 skipped |
| Production npm audit | 0 vulnerabilities |
| Exact packed Angular 22.0.0 zoneless | Browser flow and 9 axe scans passed with 0 violations |
| Exact packed Angular 22.3.3 with Zone.js | Browser flow and 9 axe scans passed with 0 violations |
| Capacitor add and sync | Each bridge discovered once with Backup UI as the only direct suite package |
| Independent packed Dropbox consumers | Encrypted compression, deduplication and exact restore passed on Angular 22.0.0 zoneless and 22.3.3 with Zone.js |
| Manual authorization and save tests | 13 tests passed, including stale handshake retirement, delayed dispatch, native acknowledgments after selection, write failure and retry |
| Final API 35 debug and R8-minified APKs | Both passed the complete synthetic fixture, including stale authorization, interoperable backup and restore, detached Dropbox restore, process recreation and WorkManager |
| API 26 headless, final debug APK | Backup, unchanged sync, preview and restore passed with 135,307,605 stored bytes. No WebView provider was installed |
| Real API 35 document provider, final debug APK | Android saved the synthetic file. Its contents were read from device storage and selected again through the system picker. Both byte comparisons matched. A cancel after the successful write was rejected |

The prior detached Dropbox replacement cancellation remains unexplained. The
fixture continues to require the restored bytes and committed report after
route destruction. It records preview, native dispatch and completion as
separate markers. A later success does not determine which side cancelled the
historical operation.

The API 35 fixture exercised the stale native token against password
creation, change and reset, preparation, decoding, selection, saving and sharing.
All rejected the retired token. Successful runs completed both manual backup
directions, detached Dropbox replacement, process recovery and WorkManager.
The early debug run missed the startup deadline. A serial retry and the final
debug APK passed with a separate 180-second startup allowance for the optional
media scenario. The restore assertions and production deadlines were unchanged.

The earlier debug run reached manual preview just after the 90-second startup
deadline while Gradle and workspace validation were running. Its late markers
showed the media probe completed in about 92 seconds. The trace includes the
following final app-process PSS samples, which are point measurements rather
than peaks.

| Stage | Debug / R8 size | Debug PSS (KiB) | R8 PSS (KiB) |
| --- | ---: | ---: | ---: |
| Snapshot | 8,391,803 bytes in both | 129,709 | 92,117 |
| Prepared | 4,217,890 / 4,218,051 bytes | 159,059 | 129,461 |
| Transferred | 5,623,856 / 5,624,068 Base64 characters | 144,779 | 99,259 |
| Decoded preview | 8,391,803 bytes in both | 187,626 | 145,027 |

The API 35 emulator reported 2,531,956 KiB of total RAM. These synthetic media
checks and the small notes round trip do not validate every file at the ceiling.
In the final debug run, the separately identified isolated WebView renderer
used 99,756 KiB PSS and 189,004 KiB RSS shortly after Base64 transfer. These are
point samples. A whole-operation peak was not measured.

## Review and release

The 64 MiB limits are staging ceilings. The earlier lower-RAM API 35 emulator
request was raised by the image to 2,560 MiB, and API 26 has no WebView provider.
A genuine lower-memory WebView and physical-device validation remain open.
API 33, 34 and 36 device images were unavailable in this workstation setup.
Authorized live Dropbox validation is separate from all synthetic tests and
requires a dedicated test registration, account and isolated directory.
Third-party share delivery is also a separate test.

Keep publication closed pending independent review, authorized live Dropbox
validation and resolution of any applicable strict credential-commit requirement.
No deployment is part of this candidate.

Review from WSL2 with:

```sh
git status --short --branch
git diff --name-status --find-renames d087b60..HEAD
git diff --check d087b60..HEAD
(cd dist/backup-ui-security/approved/packages && sha256sum -c ../../../../documentation/BACKUP-UI-SUITE-SHA256SUMS)
npm ci
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
npm exec -- node scripts/backup-packed-consumer.mjs dist
```

After independent review, push the reviewed branch with:

```sh
git push origin HEAD:feature/backup-ui-suite
```
