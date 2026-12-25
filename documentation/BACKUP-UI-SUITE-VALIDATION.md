# Backup & Restore lifecycle validation

Candidate source `7b28213d5d3d2ecef2550d611579913124475a4b` on `feature/backup-ui-suite`, based on the
reviewed head `4d100c3a6128954760f24ae5b4157f288eb8a356`. The preceding
production candidate was `03ef29bb59146a15fc19a4c40028279010cc3c23`.

## Lifecycle contracts

- A browser chooser holds one concrete input, the panel request identity and
  the authorization generation captured at launch. Cancellation, dismissal or
  destruction retires that input. Host lock or dataset replacement invalidates
  its result immediately, even before the reactive UI processes the change.
  Later requests can select the same file.
- Android binding fails closed. Checking, host lock, platform unavailability,
  denial and a failed binding have distinct status. Explicit retry shares an
  in-flight binding. A generation that loses ownership discards and revokes any
  late handle before the next binding starts.
- Each Android chooser launch has its own Activity result registration. A
  cancelled waiting request keeps its slot until the chooser returns. After
  selection, the slot remains owned until the provider read ends. Every bounded
  read checks cancellation and authorization, and the stream closes when the
  provider returns control. A blocked provider call may delay releasing the
  slot. Retired bytes cannot become a restore ticket. Provider I/O, permission
  and missing-file errors remain storage errors with distinct bridge codes.
- Native save still accepts exact cancellation before the provider write is
  admitted. The bridge then rejects cancellation, opens the provider once and
  reports `saved` to a live caller only after successful close. After the
  original WebView is destroyed, the admitted write can finish and the result
  is discarded. The bridge does not replay the transfer to a new WebView or
  authorization. Provider failure can leave a placeholder or partial file.
- Manual browser passwords last for the engine session. Android uses the
  published Keystore-backed credential manager. Manual password protection
  defaults to enabled and Dropbox defaults to disabled. The 64 MiB manual
  staging ceiling is separate from Android Dropbox file-backed streaming.

## Changed files

| Area | Files |
| --- | --- |
| Manual engine | `projects/manual-backup/src/lib/manual-backup.service.ts`, `manual-native-boundary.spec.ts` in the same directory |
| Manual Android | `NgArManualBackupPlugin.kt` and `ManualDocumentLifecycle.kt` under `projects/manual-backup/android/src/main/java/io/github/actionanand/ngar/manualbackup/` |
| Android lifecycle tests | `projects/manual-backup/testing/android/ManualDocumentLifecycleChecks.kt` |
| Manual panel | `manual-backup-panel.ts`, `manual-backup-panel.html`, `manual-messages.ts`, `backup-restore-panel.spec.ts` under `projects/backup-ui/src/lib/` |
| Browser review | `scripts/backup-ui-browser-review.mjs` |
| Documentation | `projects/manual-backup/README.md`, `projects/backup-ui/README.md`, `documentation/BACKUP-UI-SUITE.md`, `documentation/BACKUP-UI-SUITE-SHA256SUMS` and this report |

## Candidate archives

The four package versions remain 22.0.0 for Backup Core, Manual Backup and
Backup UI, and 22.3.0 for Dropbox Sync. The Android dependency is Maven 1.5.0.
Artifacts are in `dist/backup-ui-lifecycle/release/packages`. All four use
Partial-Ivy compilation with Angular 22.0.0. The LF-terminated
[SHA-256 manifest](BACKUP-UI-SUITE-SHA256SUMS) records the exact archives.

## Validation results

Node.js 24.16.0, npm and Angular ran under WSL2 using Linux dependencies.
The isolated Android fixture compiled sources extracted from the candidate
archives, using the local Gradle SDK and cache.

| Check | Result |
| --- | --- |
| Workspace production build and tests | Production library and demo builds passed. 170 tests passed in 28 files, with zero failed or skipped |
| Production npm audit | Zero vulnerabilities |
| Packed Angular 22.0.0 zoneless | Responsive flow, EN/TA/SA localization and 9 axe scans passed with zero violations |
| Packed Angular 22.3.3 with Zone.js | Same browser checks and 9 axe scans passed with zero violations |
| Independent package installation | Backup UI was the only direct suite dependency. npm resolved all three engines from a local candidate registry with normal dependency metadata |
| Capacitor sync | Both bridges resolved once by name and version |
| Candidate archive inventory | Four checksums, exact READMEs and native assets verified. The fixture and test sources are excluded |
| JVM lifecycle checks | 6 passed. Checked bounded-read cancellation, stale result retirement, provider error and close behavior, revocation, pre-dispatch cancellation, and destruction during an admitted write |
| Independent Dropbox consumers | Both Angular versions and change-detection modes passed encrypted compression, deduplication and exact restore |
| API 35 debug | Complete exact packed fixture passed, including the manual media probe, guarded and detached restore, browser interoperability, password-reset recovery and WorkManager without a WebView |
| API 35 R8 minified | Complete exact packed fixture passed after R8 minification, including password-reset recovery and the headless worker pass |
| System save and picker on API 35 | Saved exact synthetic bytes through DocumentsUI and verified the file on disk. Cancelled an open picker by exact request, retired its late result and successfully picked the file with a new request. Cancellation after successful provider close was rejected |
| API 26 headless | Exact debug APK passed backup, unchanged sync, preview and restore with 135,307,605 stored bytes |

One intermediate workspace attempt lost Chromium request interception before
two Dropbox suites could import. A separate intermediate packed Zone.js
attempt timed out during the first navigation. The exact packed consumers
later completed the same checks with the existing deadlines.

Both exact API 35 variants passed on their first run. The debug fixture
granted notification permission, and the minified fixture verified denied
permission. The optional staged-media probe used a 180-second startup
allowance. Scenario assertions and production limits were unchanged.

## Release gates and device coverage

The approved [Maven boundary proposal](MANUAL-BACKUP-MAVEN-BOUNDARIES.md)
requires native host revocation and the manager's irreversible credential
replacement to be coordinated at the actual commit boundary. Published Maven
1.5.0 cannot provide that contract. Keep this gate open until a separately
reviewed compatible Maven release implements it.

The API 35 emulator used WebView 124.0.6367.219 and reported 2,531,956 KiB
total RAM. The configured lower-memory image previously raised its RAM to
2,560 MiB. A genuine lower-memory WebView and physical devices were
unavailable. The API 26 emulator has no WebView provider, so the headless
fixture is the available API 26 coverage. The synthetic media probe checks
a staged round trip below the ceiling. App-process PSS readings are point
samples.

| Media probe stage | Debug PSS (KiB) | R8 PSS (KiB) |
| --- | ---: | ---: |
| 8,391,803-byte snapshot | 143,197 | 98,533 |
| Prepared backup | 159,412 | 128,552 |
| Base64 bridge transfer | 148,813 | 104,531 |
| Decoded preview | 192,145 | 144,831 |

The previously observed detached Dropbox restore cancellation is still
unexplained. The complete fixture retains its committed-data assertions across
route destruction. A successful run does not establish the historical cause.

Publication stays closed pending independent review, the strict credential
commit boundary and authorized live Dropbox validation with a dedicated test
registration, account and isolated directory. External share delivery and
real-account notification behavior require separate validation.

## WSL2 review

From the repository root with Linux Node.js and npm active:

```sh
git status --short --branch
git diff --name-status 4d100c3..HEAD
git diff --check 4d100c3..HEAD
(cd dist/backup-ui-lifecycle/release/packages && sha256sum -c ../../../../documentation/BACKUP-UI-SUITE-SHA256SUMS)
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
review=$(mktemp -d)
axe_archive=$(npm pack axe-core@4.12.0 --pack-destination "$review" --silent)
tar -xzf "$review/$axe_archive" -C "$review" package/axe.min.js
export BACKUP_AXE_PATH="$review/package/axe.min.js"
BACKUP_SCREENSHOTS="$review/zoneless" npm exec -- node scripts/backup-packed-consumer.mjs dist
BACKUP_SCREENSHOTS="$review/zone" BACKUP_USE_ZONE=1 BACKUP_ANGULAR_VERSION=22.3.3 \
  npm exec -- node scripts/backup-packed-consumer.mjs dist
```

The standalone JVM checks can run with the Kotlin compiler and JDK:

```sh
native=projects/manual-backup
kotlinc "$native/android/src/main/java/io/github/actionanand/ngar/manualbackup/ManualDocumentLifecycle.kt" \
  "$native/testing/android/ManualDocumentLifecycleChecks.kt" -include-runtime -d /tmp/manual-document-lifecycle.jar
java -jar /tmp/manual-document-lifecycle.jar
```

To push after independent review:

```sh
git push origin HEAD:feature/backup-ui-suite
```
