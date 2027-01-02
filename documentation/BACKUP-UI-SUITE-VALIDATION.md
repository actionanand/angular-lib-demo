# Backup UI Suite validation

## 22.3.6 Maven 1.6.3 integration

The two Android bridges use public Maven Central 1.6.3. The original archives
were downloaded and checked as ZIP archives. SHA-256 pins in the independent
Android fixture were updated from those bytes. The Dropbox AAR also matches
JitPack; the two JAR archives differ between Maven Central and JitPack, so the
fixture intentionally pins the Maven Central artifacts only. Upstream [1.6.3
release notes](https://github.com/actionanand/ar-dropbox-sync/releases/tag/1.6.3)
and [Android validation](https://github.com/actionanand/ar-dropbox-sync/actions/runs/53278273260)
provide native evidence. This version is a minimal integration atop the 22.3.5
candidate; a full Angular/Android integration test rerun was not requested
and is not claimed.

All four npm release archives compiled successfully against the Angular 22.0.0
compatibility floor under Linux Node 24.24.0 / npm 11.21.3. The archive verifier
passed for exact README bytes, sibling version pins, exports and Android assets;
all four SHA-256 checks passed. Reference: [22.3.6 SHA256SUMS](BACKUP-UI-SUITE-22.3.6-SHA256SUMS).

## 22.3.5 conflict recovery and foreground progress

The recovery follow-up reproduced two failures against reviewed commit
`b192c9c`. A lost response left an exact encrypted receipt pending after either
another device's backup or Android retention cleanup. The same regression tests
now require the browser to settle the receipt, preserve the prior history
baseline and block further uploads until explicit review. Additional tests
exercise missing and mismatched receipts, unreadable storage, account and host
changes, concurrent tabs and a history change during confirmation.

The 22.3.4 Chromium reproduction confirmed that a remote backup arriving after
password setup opened left the dialog stuck on a generic conflict, and matching
passwords rendered a redundant success message. The browser tests use synthetic
history and verify that a missing journal baseline requires a fresh review and
that an unresolved upload remains pending. The packed browser review exercises
both panels, the top-layer blocking position, keyboard focus, active-overlay
accessibility and actual spinner animation under a host reduced-motion rule.

[Candidate workflow runs](https://github.com/actionanand/angular-lib-demo/actions/workflows/dropbox-sync-android.yml?query=branch%3Afix%2Fbackup-suite-22-3-5) · [Migration guide](BACKUP-UI-SUITE-22.3.5-MIGRATION.md)

## 22.3.4 candidate with Maven 1.6.2

The four packages align at 22.3.4. The Android bridges use Maven Central
1.6.2. Its AAR SHA-256 is
`ce19f30113c00dad58893ddd789dd3bc2842264ca17ab0b203aca746bbd30eaf`, matched
independently against JitPack. The packed Android fixture verifies the
resolved coordinates and original archive bytes on the debug and release
runtime classpaths and on both bridge compile classpaths.

The native notification observer owns recovery, backoff, deadline and
dismissal. Angular keeps its permission and operation-state integration.
The packed Android job exercises recovery of seeded persisted notices,
retirement and WorkManager execution without a WebView. Directly controlled
observer faults and backoff timing belong to the upstream native tests from
the published release's [Android validation](https://github.com/actionanand/ar-dropbox-sync/actions/runs/52797969214).

[22.3.4 workflow runs](https://github.com/actionanand/angular-lib-demo/actions/workflows/dropbox-sync-android.yml?query=branch%3Afeature%2Fbackup-suite-maven-1-6-2) · [Native release](https://github.com/actionanand/ar-dropbox-sync/releases/tag/1.6.2)

## 22.3.3 biometric proof-retirement follow-up

This review starts at `92301297166bc0c87a9457441c81beaf1dd88616` on
`fix/backup-suite-22-3-3`. In the pre-fix Chromium reproduction, the Dropbox
dialog still rendered “Verified. Review the files” after proof retirement.
Native expiry and preference changes retired the grant without notifying
Angular. Manual Backup also retained the proof identifier and allowed its
biometric confirmation screen to reach submission with a retired grant.

Both bridges now notify the WebView when they retire the exact proof. The
notification carries the namespace and native authorization or verified
Dropbox session, plus the prompt request and proof IDs. Dropbox also binds
the event to the reviewed ticket. Listeners are registered before dispatch,
retired with their owners and isolated from availability observations.
Manual Backup exposes a read-only verification signal. Dropbox retains the
user's biometric choice separately from the proof, including on a replacement
review. Each confirmation requires the current proof and explicit consent.
The native Maven operation continues to enforce expiry and single use.

The focused Chromium checks cover the verification indicator, fresh prompts,
late retirement and authentication responses, owner changes, listener cleanup,
and rejection of a reset after retirement. The previous BUSY regressions
remain part of the standard Angular run. The enrolled-emulator fixture uses
real Android prompts and verifies both Maven's native grant deadline and the
WebView retirement notifications. It exercises expiry, preference toggling,
backgrounding, successful reauthentication and preserved test cloud state.

The [feature branch workflow runs](https://github.com/actionanand/angular-lib-demo/actions/workflows/dropbox-sync-android.yml?query=branch%3Afix%2Fbackup-suite-22-3-3)
record the package, Angular and native validation for each exact SHA. For this
follow-up, review the mandatory jobs and the extended biometric and receipt
job under the same workflow run. The workflow uploads the canonical archives,
synthetic debug APK, Android traces and the complete receipt digest report.
The preceding 22.3.3 report below documents the initial availability patch
and its independently reviewed candidate.

## 22.3.3 biometric availability follow-up

The patch branch `fix/backup-suite-22-3-3` started at verified remote `main`
`43d1e5e7cb55c48929155b31767a54d234712559`. The
[file diff](https://github.com/actionanand/angular-lib-demo/compare/43d1e5e7cb55c48929155b31767a54d234712559...fix/backup-suite-22-3-3)
includes the Manual Backup service, panel and native bridge, the Dropbox
headless service and reset observation bridge, fixture tests, package
manifests, archive checks and release documentation. App-specific migration,
database and credential responsibilities remain with the consumer.

### Root cause and deterministic check

The Manual Backup settings dialog starts a native password-state read and a
biometric availability query independently. Maven 1.6.1 reads the saved
credential inside its mutex. A concurrent availability sample correctly sees
the mutex locked and returns `BUSY`. Neither a credential read completing nor
the mutex unlocking changes the biometric preference, so the old observer
received no event and the dialog stayed disabled. The deferred Chromium
regression held the read, returned `BUSY`, then released the read. It failed
on the original service with `BUSY` still visible.

The service now samples after pending credential work settles. An observation
and its replies carry a native authorization token, namespace and observation
ID. Response ordering separately fences an older query or a reply that was
overtaken by a native availability event. Closing or leaving settings retires
the observer. Host revocation and destruction retire listeners and cancel work
under the original authorization. No polling is used. Both panels label
`BUSY` as temporary and keep disabled and unavailable states disabled.

Dropbox had a related preference-only observer. The native observer now
resamples from the existing Maven state, operation and reset signals. It
publishes only changes for the current verified session and exact reset
review. Aborting the review removes the UI listener and stops that native
observer. The prompt and every credential mutation still use published
Maven 1.6.1 and its native authorization, expiry and consent rules.
[Published 1.6.1 sources](https://repo.maven.apache.org/maven2/io/github/actionanand/ar/dropbox-sync/1.6.1/dropbox-sync-1.6.1-sources.jar)

### Packages and publication

The four archives are in `dist/backup-suite-22.3.3/packages` and use the
exact pins in the [committed manifest](BACKUP-UI-SUITE-22.3.3-SHA256SUMS).
Angular 22.0.0 generated the partial declarations for the Angular libraries.
The root lockfile has no workspace suite entries. Its Angular, Capacitor and
other locked dependencies are unchanged. Independent consumer lockfiles
contain one instance of each exact 22.3.3 package.

All four candidate versions returned HTTP 404 on the public registry. Each
archive's root README matched its source bytes. Root README sizes were 11,796
bytes for Backup Core, 23,780 for Backup UI, 27,031 for Dropbox Sync and 21,332
for Manual Backup. The archive check validated names, exports, declarations,
pins, native manifests, Maven 1.6.1 and the Android 26 minimum.

The initial hosted package check rejected the hashes from `/mnt/c` builds.
The Windows-mounted checkout supplied executable permission on documentation,
licenses and native source files. Comparing the packages found identical
per-file content and differences in mode on 2 Backup Core, 2 Backup UI,
11 Dropbox Sync and 13 Manual Backup entries. A fresh Git export on the WSL
Linux filesystem restored the tracked permissions and matched all four npm
SHA-1 values reported by the initial Ubuntu job. The committed SHA-256
manifest now records the Linux archives. No npm publication was performed.
The [hosted rebuild](https://github.com/actionanand/angular-lib-demo/actions/runs/52577236854)
passed the committed SHA-256 check. All four downloaded hosted archives matched
the independent Linux export byte for byte.
The [release guide](BACKUP-UI-SUITE-22.3.3-RELEASE.md) describes direct
publication, downloading exact published tarballs and verifying README
metadata and website rendering after approval.

Both bridge manifests use Maven Central 1.6.1. The published Central and
JitPack Android AARs matched
`b26ea6ee9bef1bab1365c61ee3ea7ca4890815110318932117e1d2c1f200e653`.
The Central `sync-core` and `sync-crypto` JARs matched the existing fixture
identity checks. The bridges resolve original Central archives in Gradle.
[Maven Central 1.6.1](https://central.sonatype.com/artifact/io.github.actionanand.ar/dropbox-sync/1.6.1)

### Hosted and local validation

The [extended candidate workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/52575989792)
uses `56651af7dd8d21f4ec76101d1fe5add68bbb98ee` for its mandatory Android tests,
enrolled biometric tests and strict packed WebView round trips. The checksum
follow-up `ff88bf5a0a4b67d024e3b9526b740b63f985605b` changes the manifest,
archive verification diagnostics and release instructions. The product sources
used to build the archives and native fixture are identical in both commits.
The [standard candidate workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/52577236854)
passed both Android trials, the JVM document checks and the packed consumer
and release archive checks.

| Check | Result |
| --- | --- |
| Angular production validation | WSL2 passed all 206 Chromium tests, all 13 library production builds and the production demo. The hosted build ran 205 tests before the direct button-state test was added. The new test observes the actual settings button enabling on `AVAILABLE`, disabling on `DISABLED` and `UNAVAILABLE`, and hiding on `HIDDEN`. |
| Packed independent consumers | Passed Angular 22.0.0 zoneless and Angular 22.3.3 with Zone.js against the canonical archives. The checks include separate headless installs, Manual-only, Dropbox-only and combined UI. The combined app has only Backup UI as a direct suite dependency. The minimum-version run also syncs both packed Capacitor plugins. |
| Accessibility | The packed Chromium review passed 22 scans with zero axe findings. The 11 states in each configuration cover desktop and mobile, light and dark, English, Tamil and Sanskrit, password entry, restore review and host theming. |
| Production npm audit | Passed with 0 vulnerabilities. |
| Native document and workspace lifecycle | Both hosted runs passed six deterministic document cases, file staging, cross-process workspace ownership and process-death recovery. |
| Android build, lint and Maven identity | The packed fixture compiled the debug and optimized R8 release APKs. `:app:lintDebug` and release vital lint completed. The SARIF reporter logged a quick-fix generation warning for generated Capacitor Gradle files. Gradle verified the AAR and its two companion JARs on both app runtime classpaths and the AAR on each bridge's compile classpath. |
| API 35 packed WebView | Both extended hosted trials passed the synthetic debug and minified scenarios, including Dropbox sync and restore, interrupted password reset recovery and WorkManager. Trial 1 also passed the file-backed document review for save, read-back, cancellation and staging. |
| API 35 compatibility and smoke | Passed the native file-backed benchmark through 192 MiB, the separate legacy byte-array compatibility path and both 1 MiB strict WebView receipt variants. The latter matched the complete payload and all eight receipt hashes and returned private staging to zero. |
| API 26 | Debug and minified headless probes passed with 135,307,605 stored bytes each. WebView smoke was skipped because the hosted system image reported no installed or active WebView provider. No suitable local API 26 device or emulator was available to repeat that browser test. |
| Enrolled native biometric reset | Passed with actual Android prompts for Manual Backup and Dropbox. Both Maven grants were rejected at 62,000 ms with credentials and data preserved. Fresh authentication succeeded in both scopes. The fixture also covered disabled policy, missing enrollment, an unregistered fingerprint, dismissal, cancellation, authorization revocation, credential isolation, duplicate submission, explicit Dropbox consent and replay rejection. |
| Unverified Dropbox proof | Passed through the packed bridge. A proof value outside the native authorization flow was rejected while the reset review remained usable and the synthetic listing and recovery journal remained intact. |
| Strict packed Capacitor WebView round trips | Passed all six combinations of 64, 129 and 192 MiB with compression on and off. Every restore matched the full payload and all eight position-specific JPEG SHA-256 values. Private staging returned to zero after each case. |
| Separate near-64 MiB legacy heap stress | Skipped. The standard legacy byte-array compatibility test passed with 8,332,193 original bytes. |

The [extended Android job](https://github.com/actionanand/angular-lib-demo/actions/runs/52575989792/job/162694065893)
completed successfully. Its workflow retains the original failed package hash
check, which the canonical hosted rebuild passed. An earlier hosted attempt
also caught a test helper using `Promise.withResolvers`, outside the workspace
test compilation target. The helper now uses `Promise`, and the Chromium test
passed. The local pre-fix run also picked up stale compiled Backup Core output
for a file-validation case. The clean build and complete regression run passed
that case.

| Strict payload | Compression | Encrypted bytes | Prepare ms | Restore ms |
| --- | --- | ---: | ---: | ---: |
| 64 MiB | On | 38,710,744 | 11,702 | 23,096 |
| 64 MiB | Off | 67,109,949 | 10,373 | 22,187 |
| 129 MiB | On | 78,106,951 | 18,092 | 42,651 |
| 129 MiB | Off | 135,268,429 | 16,208 | 41,929 |
| 192 MiB | On | 116,081,468 | 24,063 | 61,638 |
| 192 MiB | Off | 201,329,725 | 21,185 | 61,471 |

Local review evidence is under `dist/backup-suite-22.3.3/evidence`. It
includes the failing `race-before.log`, the passing `angular.log`, both
canonical packed consumer logs, Gradle and WebView traces, accessibility
screenshots and the original archive-mode comparison. The hosted APK is in
`evidence/hosted/optional-backup-benchmark-apk/app-debug.apk` relative to the
release directory. Its SHA-256 is
`bb1b3728935b083b1a7d6bdc0713696257e998dcd2c0661907a7fa78a19746de`.
The complete payload and receipt digests are in
`evidence/hosted/optional-backup-benchmark-traces/api35-webview-receipt-benchmark.json`.

| Local disk sample | Windows C: free bytes |
| --- | ---: |
| Before validation | 180,042,162,176 |
| During the Chromium and packed checks | 179,098,738,688 |
| After cleanup and saving hosted evidence | 179,083,419,648 |

Final free space was 958,742,528 bytes below the initial system-wide sample.
The retained release archives and evidence occupy 23,832,933 bytes. WSL's
Linux filesystem reported 975,541,899,264 bytes available at the final check.
The temporary Linux export and consumer workspaces were cleaned. Android
builds and emulators used hosted runners with one active matrix trial per
workflow. No new local SDK, AVD or Gradle workspace was needed.

The remaining physical release gates are an authorized isolated Dropbox
account, real document providers and a physical biometric device. Use the
[existing isolated validation procedure](BACKUP-UI-MAVEN-161-INTEGRATION.md)
with synthetic data and a dedicated registration. The APK from the hosted
benchmark job is an isolated test fixture. It targets no production data.

## Prior 22.3.2 validation

The source branch is `feature/backup-suite-maven-1-6-1`. Its reviewed
starting point is remote `main` at `d06f3b456f411d1f05b7bcc49cd300b7f566dd3c`.
All four suite packages are version 22.3.2. Both Android bridges use
`io.github.actionanand.ar:dropbox-sync:1.6.1`.

| Verified check | Result |
| --- | --- |
| WSL2 Angular workspace | All 13 library production builds, the demo production build and 178 Chromium tests in 28 files passed |
| Angular policy regressions | 93 Dropbox tests and 21 Manual Backup tests passed. The coverage includes authenticated restores, historical passwords, strict rejection before adapter access, old or mismatched native policy and stale review ownership |
| Production npm audit | Zero vulnerabilities |
| Exact packed Angular consumers | Angular 22.0.0 zoneless and Angular 22.3.3 with Zone.js passed AOT, browser round trips and 11 axe scans each. Each scan reported zero violations |
| Standalone package consumption | Core utilities and both headless engines loaded independently. The Dropbox root and headless entry point share one service. Capacitor discovered only the expected plugin in each standalone fixture and both plugins once in the combined fixture |
| Release archives | Four source-identical root READMEs, exact 22.3.2 pins, public entry points, licenses, Android sources and manifests verified. A second clean staging build and the GitHub release artifact matched all four SHA-256 hashes. npm publication dry-runs completed |
| Android builds | Debug and R8-minified release from the exact npm archives passed. Both bridge debug compile classpaths and both app runtime classpaths resolved the verified Central 1.6.1 binaries |
| Manual document lifecycle | All six deterministic checks passed, with separate native staging and workspace process-death checks |
| API 35 native fixtures | Debug and minified WebView and WorkManager passed. The fixture covered strict and permissive restoration, native policy mismatch, history, cross-platform encrypted backups, and interrupted and detached operations |
| API 26 native fixtures | Debug and minified headless tests passed. Each verified 135,307,605 stored bytes. The cached image provides Chromium 69.0.3497.100 and the existing Chromium 120 baseline skipped its WebView check |
| Published Maven artifacts | Four binaries, four source JARs, four POMs and four Gradle metadata files downloaded from each provider |
| Kotlin policy compatibility | The same synthetic config client compiled and ran against the Central and JitPack binaries. All published Kotlin sources matched across providers |
| CardNest reference | Remote feature head `8f2e24d6b3aaa7b0cda963104831619c58d0898b` confirmed. Its only direct suite dependency is `@ng-ar/backup-ui@22.3.1`. The suite fixture uses synthetic data |

Maven Central and JitPack publish byte-identical Dropbox and Compose AARs.
Their core and crypto JAR checksums differ. Their POMs use the respective
provider coordinates and pin suite dependencies to 1.6.1. JitPack's Gradle
metadata uses the repository-level component identity while its dependency
coordinates use the submodule group. The Android integration verifies the
actual Maven Central classpath artifacts. See the
[Maven integration guide](BACKUP-UI-MAVEN-161-INTEGRATION.md) for binary hashes.

## Targeted 22.3.2 hardening

The follow-up starts from `ff802320dd214ffbc4be960d2952438f25c443de` and
retains all four npm versions and the Central Maven 1.6.1 pins. In the original
implementation, controlled delays in the local snapshot or remote account
read let both engines use permissive data after strict policy was enabled.
The four browser race cases failed before the fix. They now reject before
`preview` or `applyRestore` and leave no review available for apply.

The added cases also cover a Dropbox review dismissed during remote
validation, policy changes during delayed native authorization or bridge
privacy verification, default filename selection, incompatible overrides,
and an incompatible browser save-picker rename. The Android fixture exercises
rejection in both byte-array and file-backed native preparation. The
DocumentsUI test supplies the same allowlist during preparation and selection.

All 13 production library builds, the demo build and 194 Chromium tests in
28 files passed locally. The production npm audit reported zero vulnerabilities.
The six manual document lifecycle checks and the separate staging and
workspace process-death checks passed. A stubbed npm command confirmed that
the proposed release script preserves the dependency order and stops after a
failed Dropbox publish without invoking the remaining package commands.

Two independent archive builds matched the refreshed
[SHA-256 manifest](BACKUP-UI-SUITE-22.3.2-SHA256SUMS). The archive check compared
each root README with its source and verified the exports, Android sources,
licenses and package metadata. Backup Core was byte-identical to the
previous candidate.

The exact archives passed the packed Angular 22.0.0 zoneless and 22.3.3
Zone.js consumer runs, each with 11 axe scans and zero violations. The debug
and R8 APKs resolved the verified Central Maven 1.6.1 binaries for both
Capacitor bridges. API 35 passed both restore and WorkManager fixture variants
and the real DocumentsUI save, extension-filtered selection, cancellation,
read-back and staging cleanup. Its native file-backed benchmarks passed at
64, 129 and 192 MiB in both compression modes. The 8 MiB legacy probe and the
two packed WebView receipt smoke cases also passed. API 26 passed both headless
variants. The cached API 26 image uses Chromium 69, so the existing WebView
baseline check skipped it.

## Manual legacy decoder handoff

From `ef791f77190939dfc97b7c5b532d44c4f366ab62`, the delayed header inspection
test reproduced a call to `legacyDecode` after the host switched to
encrypted-only restore. The guarded path rechecks cancellation, host
authorization, selection ownership and policy just before the callback.
The regression confirms zero legacy decoder, adapter preview or apply calls.
Additional cases cover a released native selection, a revoked native grant
and a successful permissive legacy restore.

The full production build and Chromium suites passed with 198 tests in 28
files. Two clean 22.3.2 archive builds produced the same hashes. Every
archived README matches its source. The Manual Backup archive is the only
archive with a changed checksum. Maven remains 1.6.1.

## Historical npm README investigation

The integrity-checked public tarballs contain a substantial root README for
each of the eight historical package/version pairs.

| Package | Archived 22.3.0 README bytes | Archived 22.3.1 README bytes |
| --- | ---: | ---: |
| Backup Core | 10,396 | 10,747 |
| Dropbox Sync | 24,466 | 24,816 |
| Manual Backup | 15,752 | 17,996 |
| Backup UI | 21,951 | 22,300 |

At candidate review the full npm registry metadata returned
`readmeFilename: README.md` and a byte-for-byte match with each 22.3.1
archive. All four version histories still show `0.0.0-stage`. The version
objects themselves omit README content. The earlier release audit saw
missing package-level README metadata even though the archived README was
present. These observations establish the distinction between stored archive
content and publication metadata. Registry evidence alone cannot determine
the cause of historical website rendering failures. The
[22.3.2 release checklist](BACKUP-UI-SUITE-22.3.2-RELEASE.md) requires
post-publication tarball, metadata and public rendering checks.

## Runtime candidate evidence

The packed browser cases cover combined, Manual-only and standalone Dropbox
usage. They exercise plain and authenticated encrypted content, historical
password retry, keyboard focus, localization, a custom restore message and
light, dark, system and host palettes. The native fixture uses synthetic
remote storage.

The standalone API 35 DocumentsUI save, extension-filtered picker, cancellation,
file-backed read-back and staging cleanup passed. A preceding DocumentsUI run stalled while reusing the app
after the smoke test. The driver now starts the dedicated fixture page to
avoid racing the smoke workflow. The first local biometric and receipt
attempts also used app state from earlier tests. The biometric fixture assumed
its own seeded credential, while the receipt metric included a prepared file
left behind by the timed-out document test. Those attempts are tracked
separately from the isolated reruns.

The native file-backed benchmark covered 64, 129 and 192 MiB with compression
on and off. All six full-payload SHA-256 values matched on restore. Across
these native samples, the largest sampled Java heap was 21,204,496 bytes,
process PSS was 71,772 KiB and verified staging occupied 402,577,187 bytes.
Native encode time ranged from 6,457 to 22,604 ms and decode time ranged from
3,301 to 5,303 ms. The separate legacy compatibility probe passed at
8 MiB, with 42,216,816 Java heap bytes and 94,473 KiB process PSS sampled.
The large trials used file-backed operations.

The [web matrix](https://github.com/actionanand/angular-lib-demo/actions/runs/52483037283)
passed Node 22, 24 and 26. The
[hosted packed suite](https://github.com/actionanand/angular-lib-demo/actions/runs/52483037166/job/162362126651)
and [mandatory document lifecycle job](https://github.com/actionanand/angular-lib-demo/actions/runs/52483037166/job/162362127001)
passed on the implementation commit. The [archive checksum manifest](BACKUP-UI-SUITE-22.3.2-SHA256SUMS)
matches the four hosted archives. Both hosted Android fixture trials completed
successfully, including API 35 and API 26. The two dispatch-only jobs were
skipped on that push. Enrolled biometrics and large WebView receipts were
run separately on the reused local API 35 emulator.
[Hosted Android run](https://github.com/actionanand/angular-lib-demo/actions/runs/52483037166)

### Isolated API 35 biometrics and receipts

Actual emulator biometric prompts verified successful reset, cancellation,
unregistered fingerprints, Manual Backup authorization revocation and
duplicate submission, and Dropbox destructive consent and proof replay
rejection. Maven rejected the expired Manual Backup and Dropbox grants after
62,001 ms and 62,004 ms respectively. Both original credentials were verified
after the rejected resets. The Dropbox journal and managed listing stayed
unchanged.

The Capacitor WebView exercised strict encrypted-only, file-backed restore in
all six trials. Each round trip matched the full payload SHA-256 and the
individual SHA-256 of all eight synthetic JPEGs. Private staging returned to
zero after each run. The table excludes time waiting for DocumentsUI.

| Size | Compression | Encrypted bytes | Prepare ms | Restore ms |
| ---: | --- | ---: | ---: | ---: |
| 64 MiB | On | 38,710,744 | 12,530 | 20,506 |
| 64 MiB | Off | 67,109,949 | 11,071 | 19,262 |
| 129 MiB | On | 78,106,951 | 21,184 | 41,186 |
| 129 MiB | Off | 135,268,429 | 23,641 | 38,111 |
| 192 MiB | On | 116,081,468 | 31,137 | 61,201 |
| 192 MiB | Off | 201,329,725 | 26,091 | 56,700 |

Checkpoint maxima were 22,915,088 Java heap bytes, 129,257 KiB app
PSS, 16,100,000 sampled JavaScript heap bytes and
201,329,725 private staging bytes. These are checkpoint samples.
The local `api35-webview-receipt-benchmark.json` contains the per-receipt
hashes. The memory checkpoint file and emulator trace are retained alongside
it.

### Disk and remaining release gates

| Filesystem | Before | During | After scoped cleanup |
| --- | ---: | ---: | ---: |
| WSL2 Linux used | 39 GiB | 46 GiB | 45 GiB |
| Windows C drive used | 294 GiB | 302 GiB | 303 GiB |

The existing SDK, Gradle caches and two AVDs were reused. The task's
temporary fixture directories and duplicate archive copies were removed.
The verified archives, APKs and validation evidence remain in a candidate
directory of approximately 20 MiB. The reusable AVDs occupy 8.3 GiB after
testing. The API 26 WebView, an authorized live Dropbox account and physical
device behavior remain release gates. The 8 MiB legacy probe is the tested
byte-array size. The six large WebView cases used file-backed operations.

## Archived 22.3.0 validation

> **npm README refresh:** The four package READMEs have been expanded without changing package versions or runtime code. The release archives were repacked in WSL2, their embedded READMEs and SHA-256 checksums verified, and the updated manifest committed as `1d7ad4ebe2fd8d66fda29fa8915c9c236547f665`. The historical runtime validation and APK results below refer to the previously verified candidate from `b52c2def7bd182777e931b242c53df02b8a2ceec`; package documentation changed, not the runtime implementation. Physical-device and live-service gates remain open.

## Release-boundary follow-up

Starting commit `0de97bb8cdbe6b1777937081ca69c6516739c699`. The targeted
production fix is `8719045ef935a2486e1f301af9e5f46c6fc31594`. All four npm
versions remain 22.3.0 and both Android bridges still use Maven 1.6.0.

The independent lock report reproduced on WSL2 with Temurin Java 21.0.13.1.
Process A opened two workspaces without closing either. On the original code,
the second open probed the first lease through a second channel. Closing that
channel released the operating-system lock. Process B then reclaimed the first
workspace while A was still alive. The new process-owned set prevents the probe
before it opens a channel, under the existing registry lock. B now preserves
both workspaces and their exact contents while A is alive. After forcibly
terminating A, B reclaims both directories and preserves its own workspace,
unrelated files and an existing share. All six document lifecycle checks and
the staging checks passed in the same Linux Java run.
[Java 21 FileLock platform dependencies](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/channels/FileLock.html)

The [enrolled expiry and large WebView job](https://github.com/actionanand/angular-lib-demo/actions/runs/52100697755/job/161108056150)
passed on API 35. The fixture held actual Maven grants past 60 seconds and
called the native reset APIs directly. This checks Maven's expiry without
relying on the Capacitor bridge's own timer to discard the grant first.

| Scope | Elapsed after obtaining the grant | Verified result |
| --- | ---: | --- |
| Manual Backup | 62,001 ms | `AuthorizationRevoked`. A newly encoded backup still decrypted with the original saved password |
| Dropbox | 62,000 ms | `AUTHORIZATION_CANCELLED`. The reset journal stayed clear, the complete remote listing was unchanged, and the original password still unlocked the backup |

Both real prompt suites also passed successful reset, dismissal, cancellation,
and rejection of the nonmatching fingerprint. The Manual Backup run verified
host revocation and duplicate submission. The Dropbox run verified explicit
destructive consent and rejection of proof replay.

All six large packed WebView round trips matched the original SHA-256 values
recorded below for the same datasets. Tracked private bytes returned to zero
after every restore. The timing includes app preparation and guarded restore,
with the time waiting for the user in DocumentsUI excluded.

| Size | Compression | Encrypted bytes | Prepare / restore ms |
| ---: | --- | ---: | ---: |
| 64 MiB | On | 38,710,744 | 14,839 / 29,535 |
| 64 MiB | Off | 67,109,949 | 13,554 / 29,835 |
| 129 MiB | On | 78,106,951 | 22,573 / 55,569 |
| 129 MiB | Off | 135,268,429 | 20,300 / 55,480 |
| 192 MiB | On | 116,081,468 | 35,881 / 81,955 |
| 192 MiB | Off | 201,329,725 | 27,046 / 81,487 |

The checkpoint maxima across those six runs were 20,146,240 Java heap bytes,
113,640 KiB app PSS and 14,300,000 JavaScript heap bytes. Complete checkpoint
samples and hashes are retained in `dist/backup-maven160/release/lease-expiry`.

The API 26 Google APIs image has an active WebView supplied by Chrome
69.0.3497.100, which is too old for the Angular 22 fixture. Its separate
headless runs also failed, with `JobCancellationException` and
`IllegalStateException` respectively. The
[mandatory rerun](https://github.com/actionanand/angular-lib-demo/actions/runs/52102390087)
passed all mandatory jobs. Both API 35 trials passed debug and minified smoke,
including restore, WorkManager, and process-death cleanup. The first trial
also passed Android DocumentsUI and its small WebView benchmark in both
compression modes. The native file and 8 MiB legacy probes passed. The default
API 26 image passed debug and minified headless backup and restore, with
135,307,605 verified stored bytes in each case. That image reported no active
WebView provider. No device with a supported API 26 WebView was attached.
[Angular 22 browser support](https://angular.dev/reference/versions#browser-support)

The [SHA-256 manifest](BACKUP-UI-SUITE-SHA256SUMS) covers the regenerated
candidates in `dist/backup-maven160/release/packages`. Only the Manual Backup
tarball changed bytes. The previous candidates remain under
`dist/backup-maven160/release/previous-lease-candidates`. A clean rebuild matched
all four checksums and each exact public npm registry version returned HTTP 404.

The WSL2 run passed all 173 tests across 28 files, all 13 library builds and
the demo production build. Packed Angular 22.0.0 zoneless and 22.3.3 Zone.js
applications both rebuilt with AOT, completed their browser round trips and
passed nine axe scans each. Capacitor discovered each native plugin once.
Both full and production npm audits found zero vulnerabilities.

### Isolated CardNest candidate

`dist/backup-maven160/release/cardnest-validation/cardnest-backup-validation-22.3.0.apk`
is a 35,529,005-byte debug APK from CardNest `61253b6a6ad638d4b2bc46d4e263e26706f29b99`
and the exact suite archives. The candidate exposes the native Manual Backup
panel through a dedicated settings route and uses CardNest's SQLite export,
schema review and revision-checked replacement. Dropbox stays disabled. The
package ID is `com.actionanand.cardnest.app.backupvalidation`, with min SDK 26,
target SDK 36 and arm64, armv7, x86 and x86_64 libraries. APK Signature Scheme
v2 verification passed with a disposable Android debug key. The APK requests
neither `READ_SMS` nor `RECEIVE_SMS`. No device was connected to install it.

APK SHA-256 is
`1d24c43e89b6d2e09f21279a42f5afc266eda839b728a81e0b1405d453361285`.
The same directory contains the checksum, signature output, manifest summary
and isolated overlay inputs. The first native build hit a Kotlin 2.2 metadata
error. Pinning Kotlin 2.4.20 in the isolated build let the same Gradle 9.1 and
AGP 9.0.1 toolchain compile the actual Maven 1.6.0 artifact. No CardNest
checkout files or production signing credentials were changed. See the
[physical-device checklist](BACKUP-UI-MAVEN-160-INTEGRATION.md#physical-device-checklist).

Windows free space was 211,076,825,088 bytes before this follow-up and
210,566,881,280 bytes immediately after APK verification and cleanup. Removing
the task-owned Android staging and debug signing scratch freed 160,997,376
bytes at that checkpoint. The Linux Java reproduction and the isolated WSL2
frontend build removed their own scratch trees. The existing SDK, Gradle
distribution and shared dependency cache were reused. No local AVD was created.

**READY FOR PHYSICAL DEVICE VALIDATION.** The isolated APK has passed build,
signature and manifest verification. Physical installation, receipt restore
and biometric testing remain open alongside a supported API 26 WebView,
authorized live Dropbox, and a production-signed CardNest upgrade.

## Original 22.3.0 validation

The reviewed starting commit was `9a830dada320c87433716a54856061c992ce6b2a`
on `feature/backup-ui-suite`. The release source and hosted fixture commit is
`4070a3d34312a9e728cdc8e4ed0921149d1f166e`. The enrolled fixture setup was
subsequently corrected in `8b27cf82f4ac2834d4cee384c8e54b35c2be3526`, which
changes only a fixture excluded from the npm packages. The cumulative diff starts at
`36f622e124d42be65f49979dcacc10bf558550d6`.

## Changes

- All four suite packages use 22.3.0. Backup UI installs the three engines
  transitively at exact 22.3.0 versions. The test consumer verifies one copy
  of each in the lockfile. Angular 22.0.0 remains the minimum compilation and
  consumer version. Node, Angular and Capacitor workspace dependency pins
  and the root lockfile are unchanged.
- Two Vitest screenshots used relative `dist/` paths from a library spec.
  Removed those writes. The browser review keeps its screenshots in the
  directory supplied by the caller. The full regression suite left no
  `projects/dropbox-sync/src/lib/dist/` directory.
- The Manual Backup bridge leases its private workspace while its process can
  access it. Cold startup reclaims abandoned staging, while live instances,
  selected originals and completed export grants are preserved. The native
  test kills a distinct process holding a lease, checks it is preserved while
  active, and checks reclamation after termination. The APK fixture also seeds
  an interrupted stage and tries its previous handle after cold restart.
- The legacy Android byte bridge checks known large Base64 allocations against
  available Java heap before allocating. Its configured 64 MiB ceiling is
  unchanged. This check cannot predict the device's peak WebView use or all the
  allocations inside legacy decompression. Normal compatibility uses an 8 MiB
  native dataset and the packed app also exercises an ordinary legacy backup and
  restores a browser-produced encrypted backup.
- The near-64 MiB legacy stress case is opt-in and has its own exit status.
  The API 26 headless step runs independently of the API 35 result. Debug and
  minified APKs run through both headless variants. API 35 still covers the
  WebView, WorkManager, process recreation and Android DocumentsUI.
- A duplicate Manual Backup biometric submission previously retired the proof
  used by the in-flight submission. A busy request now exits without touching
  that proof. The active submission releases only its own proof. The handset's
  native authorization and revocation checks still apply.

## Candidate archives and local validation

All four exact version endpoints returned HTTP 404 on the official npm
registry. The candidates are in `dist/backup-maven160/release/packages`. The
[SHA-256 manifest](BACKUP-UI-SUITE-SHA256SUMS) identifies the exact tarballs.
All four checks passed. The previous candidates were retained separately
under `dist/backup-maven160/release/previous-candidates`.

| Check | Result |
| --- | --- |
| WSL2 production build | All 13 libraries and the production demo built with Node 24.16.0 and npm 11.13.0 |
| Angular browser regression | All 173 passed across 28 files in both WSL2 and hosted CI on the final source. All 18 Manual Backup tests passed, including the new duplicate-submission regression |
| npm audit | Zero vulnerabilities in both full and production-only audits |
| Packed Angular 22.0.0 zoneless | Independent AOT production build, real browser round trip and nine axe scans passed with zero violations |
| Packed Angular 22.3.3 with Zone.js | Independent AOT production build, real browser round trip and nine axe scans passed with zero violations |
| Packed Capacitor discovery | Both plugins discovered once after syncing a consumer with only Backup UI as its suite dependency |
| Node 22 compatibility smoke | Final exact archive installation and Capacitor discovery passed with Node 22.23.1 and npm 10.9.8 |
| Native JVM lifecycle | All six document lifecycle checks, staged-file checks and the separate-process lease tests passed |
| Pack and source review | Partial-Ivy at Angular 22.0.0. Packed README matches sources, both bridges declare Maven 1.6.0, and public exports resolve in the independent app. Fixtures are excluded |
| Device testing | See hosted jobs and open gates below |

Both shipped bridges use Maven Central exclusively. The Central AAR and
companion JARs were downloaded independently and hashed. The packed consumer
Gradle check validates the original archives on debug, release and bridge
compile classpaths.

| Artifact | Maven Central SHA-256 | JitPack SHA-256 |
| --- | --- | --- |
| `dropbox-sync-1.6.0.aar` | `edb770bb83f07617e7502425f8af413305f4991a925af27ba3c1d0cebb17f2f7` | Same |
| `sync-core-1.6.0.jar` | `88d2884670f718c32980ff3548ab1a590a9eeb073ab549aabbb649f93612b67d` | `93f273a12d8c351c6e60c7ecd85cf30d474916ea16e6afe12b7775ee057d36c5` |
| `sync-crypto-1.6.0.jar` | `3911dc784fb2b48b9fbc58464b11777eb2cb653b1d3cb7341afc357322065860` | `f9d1215dcb6f8a14082eabe0f0187c8803eddee95e90cf73b6a00224608777c0` |

All three JitPack URLs responded successfully. The JitPack build reports the
1.6.0 tag at `de86a32ec81f2a5dfe7041e123c495f96a5cf98d`. Its POM declares JitPack
companion coordinates. The JARs contain the same class names, and inspection
found different module-mangled Kotlin internal method names. The candidate
uses the verified Central dependency graph. No reference to those mangled
Core or Crypto symbols was present in the shared AAR's class files. A JitPack
standalone JVM smoke test compressed and encrypted synthetic data with Central
and restored it with JitPack, then repeated in the opposite direction. Both
restores returned content hash
`16bf157c52ceaac47323cb2831a3a0b973ae699a75d9a476ae815936b10c0e26`.
The Android fixture uses Central. JitPack Android app runtime validation remains pending.
[Maven Central AAR](https://repo.maven.apache.org/maven2/io/github/actionanand/ar/dropbox-sync/1.6.0/dropbox-sync-1.6.0.aar) ·
[JitPack build](https://jitpack.io/api/builds/com.github.actionanand/ar-dropbox-sync/1.6.0) ·
[JitPack POM](https://jitpack.io/com/github/actionanand/ar-dropbox-sync/dropbox-sync/1.6.0/dropbox-sync-1.6.0.pom)

## Hosted Android and larger backups

The [push workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/52085740676)
and [manual workflow with enrolled biometrics and large WebView datasets](https://github.com/actionanand/angular-lib-demo/actions/runs/52085767415)
target the same source commit. Three earlier runs were cancelled when review
found that the fixture registered the Dropbox biometric policy under the
review-only namespace. The real reset runs in the persistent fixture namespace.
The [preceding workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/52084939931)
uses the corrected namespace and predates the Manual Backup biometric race fix.
Its API 35 debug/minified fixture and API 26 debug/minified headless checks passed.
Both API 26 runs stored 135,307,605 verified bytes. That emulator image reported
no WebView provider installed. API 26 is qualified here for the native headless
path. A supported WebView on an API 26 device is a separate validation gate.

All mandatory jobs in the [final push workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/52085740676)
passed. Both API 35 trials ran debug and R8 smoke tests, process-death staging
recovery and WorkManager. The [first trial](https://github.com/actionanand/angular-lib-demo/actions/runs/52085740676/job/161052652727)
also verified provider save/read and exact cancellation. The API 26 debug and
minified headless probes each passed with 135,307,605 stored bytes and confirmed
the absence of a WebView provider on that image. The file benchmark returned
six matching hashes. The ordinary legacy smoke backed up 8,332,193 bytes into
5,446,065 bytes and restored the same hash. Preparation and restore took
1,928 ms and 1,804 ms respectively. It sampled 46,607,664 bytes of Java heap and
99,312 KiB app PSS. The optional near-ceiling legacy test did not run.

The manual benchmark runs the packed Angular service and Capacitor plugin in
the Android WebView. It prepares an encrypted backup, saves and selects it
through DocumentsUI, previews it and commits a revision-checked replacement.
Each dataset includes synthetic records, wallets, categories, settings and JPEG
receipts. It runs each size with compression on and off. The fixture compares
streamed original and restored SHA-256 hashes, checks the published byte length
and reports cleanup. Time excludes user interface wait from prepare and
restore metrics. App PSS, Java heap, private files and renderer RSS are
checkpoint samples. JavaScript heap is sampled during polling where Chromium
exposes it. Whole-operation memory and temporary disk peaks remain unmeasured.

The final push's packed 1 MiB WebView fixture passed in both modes. Both
restores matched the original hash
`aafa9b6a4986d7b61d73125f1a677b1a38bb318bc561181928be39548e7d3ff4`.
All sampled private staging files were reclaimed after each restore.

| Compression | Encrypted bytes | Prepare / restore ms | Maximum sampled app PSS KiB | Maximum sampled Java heap bytes | Sampled WebView renderer RSS KiB | Tracked private bytes at prepare |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| On | 774,969 | 3,727 / 2,072 | 126,435 | 12,670,704 | 178,852 | 1,823,545 |
| Off | 1,048,653 | 3,581 / 2,069 | 127,936 | 10,389,504 | 184,116 | 1,048,653 |

The JavaScript heap sample was 14,300,000 bytes in both 1 MiB runs. The
renderer column shows the larger WebView child RSS seen at the checkpoints.

The [final-source extended job](https://github.com/actionanand/angular-lib-demo/actions/runs/52085767415/job/161060388847)
and the [preceding extended job](https://github.com/actionanand/angular-lib-demo/actions/runs/52084939931/job/161057874617)
each completed all six large packed WebView round trips. Compression reduced
stored sizes by about 42%. All restored hashes matched and all tracked private
files were gone at the cleanup checkpoint. The timings and memory below are
from the final-source job. Both extended jobs failed the separate biometric
setup before enrollment. They requested a backup while the synthetic cloud
schedule was still off, which Maven rejects as disabled. The fixture now
enables manual backups after setting the synthetic password, as in the
passing core Android smoke test. The
[enrolled-emulator retry](https://github.com/actionanand/angular-lib-demo/actions/runs/52088996643)
passed the mandatory matrix, verified disabled and unavailable states for both
scopes, and reached Android Settings. The fingerprint enrollment driver then
timed out before either prompt could be exercised. The
[first driver retry](https://github.com/actionanand/angular-lib-demo/actions/runs/52092028568/job/161072818198)
completed enrollment in Android Settings. The first Manual Backup prompt
rejected an unenrolled finger and handled dismissal and explicit cancellation.
The immediate next prompt returned before it appeared. The driver now waits
for the app to regain Android input focus before requesting each next prompt.
The driver and CI changes leave the package sources and tarball hashes unchanged.

| Original MiB | Compression | Encrypted bytes | Prepare / restore ms | App PSS KiB | Java heap bytes | Renderer RSS KiB | Tracked private bytes |
| ---: | --- | ---: | --- | ---: | ---: | ---: | ---: |
| 64 | On | 38,710,744 | 24,378 / 30,995 | 103,694 | 12,117,904 | 203,196 | 38,710,744 |
| 64 | Off | 67,109,949 | 11,004 / 19,769 | 97,962 | 10,365,056 | 207,160 | 134,218,813 |
| 129 | On | 78,106,951 | 17,688 / 38,003 | 125,897 | 45,004,816 | 195,084 | 78,106,951 |
| 129 | Off | 135,268,429 | 15,734 / 37,673 | 109,303 | 27,469,840 | 204,656 | 135,268,429 |
| 192 | On | 116,081,468 | 23,524 / 55,656 | 108,471 | 18,311,184 | 204,644 | 116,081,468 |
| 192 | Off | 201,329,725 | 20,832 / 54,437 | 106,708 | 12,507,152 | 189,176 | 201,329,725 |

Each final-source run reported 21,700,000 bytes at its largest JavaScript heap sample.
The app PSS, Java heap, renderer RSS and private-byte columns are maxima of
the available samples. The original and restored SHA-256 values were equal
in both compression modes.

| Original bytes | SHA-256 |
| ---: | --- |
| 67,108,864 | `a323bf3521a650da908afcc38f2485537d2979b3137373c73ea591093012c3a4` |
| 135,266,304 | `6b9b41757d893d6fcc00f3af26f7851b6e916949634bb4936ca85acabe2a6808` |
| 201,326,592 | `7523936b2c5ddcddf11ed658e892f0707a11e89033a2385f8f94eb04f79621d3` |

### Enrolled API 35 biometrics

The [final enrolled-emulator job](https://github.com/actionanand/angular-lib-demo/actions/runs/52092582148/job/161074622823)
passed using the debug synthetic APK from the corrected fixture. It enrolled a
fingerprint through Android Settings, then presented matching and nonmatching
fingers through the emulator sensor to the actual system prompt and Maven
authorization implementation. Both scopes reported disabled and unavailable
states before enrollment.

| Scope | Observed result |
| --- | --- |
| Manual Backup | Rejected an unenrolled finger, passed prompt dismissal and explicit cancellation, and committed a verified reset. Host generation revocation retired the prior proof. Two simultaneous submissions yielded one commit. The Dropbox credential and remote listing were preserved |
| Dropbox | Rejected an unenrolled finger, passed dismissal and explicit cancellation, and committed a verified recovery reset after explicit destructive consent. Authentication alone left the prior remote listing intact. Replaying the committed proof failed. The Manual Backup credential remained usable |

The enrolled check used the debug APK. The R8 smoke runs separately covered the
disabled preference. A timed biometric expiry and physical device behavior
were outside the executed enrolled scenarios. The emulator drives the real
Android prompt with the documented virtual fingerprint sensor.
[Android emulator fingerprint commands](https://developer.android.com/studio/run/emulator-console#fingerprint-simulation)

### Native Kotlin measurements

The API 35 direct Kotlin probe in the first final push job verified six matching
Maven file round trips and reproduced the historical stored sizes. The older
near-limit legacy byte-array process reported `OutOfMemoryError`.
[Historical stress job](https://github.com/actionanand/angular-lib-demo/actions/runs/52077272062/job/161025459330)

| Original bytes | Compression | Encrypted bytes | Encode / decode ms | Java heap MiB | App PSS KiB | Retained file bytes |
| ---: | --- | ---: | --- | ---: | ---: | ---: |
| 67,107,163 | On | 49,101,587 | 5,234 / 2,029 | 15.98 | 68,388 | 232,417,500 |
| 67,107,163 | Off | 67,108,248 | 3,991 / 1,878 | 19.31 | 71,602 | 268,430,822 |
| 135,226,921 | On | 99,703,854 | 6,887 / 2,351 | 11.75 | 64,888 | 469,861,550 |
| 135,226,921 | Off | 135,229,046 | 4,578 / 2,059 | 6.25 | 60,485 | 540,911,934 |
| 201,287,027 | On | 148,770,564 | 8,464 / 2,685 | 6.20 | 59,491 | 700,115,182 |
| 201,287,027 | Off | 201,290,160 | 5,029 / 2,180 | 13.16 | 65,534 | 805,154,374 |

| Original bytes | SHA-256 of original and restored bytes in both modes |
| ---: | --- |
| 67,107,163 | `3fe7959eb665c52c989b386c135ae09ee214c999e4bd3f22b2f4ef148e29ce0e` |
| 135,226,921 | `da1cc5141851030c78e3a4b6b85ce3c3301664b475362fec1ab4444f77009f67` |
| 201,287,027 | `e2818c1f88f71269c66bf24542ca20f05e6f7c0f0e9d8f34708c91bd5ad025ee` |

## Warnings and disk usage

The deprecated `ng-packagr` builder still generated the verified Partial-Ivy
packages. Legacy Sass imports in existing libraries remain a Dart Sass 3
migration item. Vite warns that the demo's ESM test configuration may need an
ESM extension or scope under a future native loader. The Dropbox demo
stylesheet is 3.46 kB against a 2 kB warning threshold. All builds and tests
completed despite those warnings. No build-system or visual migration was
made for these warnings in the Backup UI release.

The Windows workspace volume started with 211,150,643,200 bytes free. After
reproducing the four exact tarball hashes and retaining archives and logs, it
had 211,102,543,872 bytes free, a difference of about 45.9 MiB at the measurement
point. Removing the final
disposable Capacitor fixture reclaimed 119,767,040 allocated bytes in WSL2.
WSL2 still had approximately 936 GiB available. Local validation reused the
installed Node, browser and JDK, and created no local AVD, SDK or Gradle cache.
Hosted Android validation uses one emulator at a time within the fixture
matrix. The optional job reuses the debug APK generated by the matrix.

## Release gates

**READY FOR PHYSICAL DEVICE VALIDATION.** Production-signed CardNest upgrades,
physical-device biometrics, a supported API 26 WebView if available, and
authorized live Dropbox validation remain unexecuted. The isolated consumers
use synthetic data. The ordinary CardNest
and LocalTell checkouts were used only for read-only review. Follow the
[CardNest trial migration](BACKUP-UI-MAVEN-160-INTEGRATION.md#cardnest-trial-migration).

For live Dropbox testing, register a dedicated App Folder application, allow
only the account and file scopes used by the suite, register the isolated
browser redirect and Android callback, then use a separate test account and
managed directory. Keep production registrations, accounts and backups out of
the fixture. Test backup, a second-device listing and restore, password
rotation, interrupted recovery and explicit renewed reset review with synthetic
data only. Confirm the recovery copy and scope of deletion before consenting
on Android. Retest revoked credentials and reinstall/cold-start behavior.
Browser fixed-name replacement, retention deletion and forgotten-password
reset remain disabled.

## Independent review from WSL2

From the repository root with Linux Node and npm active:

```sh
git branch --show-current
git pull --ff-only https://github.com/actionanand/angular-lib-demo.git feature/backup-ui-suite
git diff --check 36f622e..HEAD
git status --short --branch
node --version
npm --version
npm ci
npx playwright install chromium
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
(cd dist && sha256sum -c ../documentation/BACKUP-UI-SUITE-SHA256SUMS)
(cd dist/backup-maven160/release/packages && sha256sum -c SHA256SUMS)
bash scripts/backup-manual-document-lifecycle.sh

axe_root=$(mktemp -d)
axe_archive=$(npm pack axe-core@4.12.0 --pack-destination "$axe_root" --silent)
tar -xzf "$axe_root/$axe_archive" -C "$axe_root" package/axe.min.js
export BACKUP_AXE_PATH="$axe_root/package/axe.min.js"
BACKUP_SCREENSHOTS="$axe_root/zoneless" BACKUP_CAPACITOR_SYNC=1 npm exec -- node scripts/backup-packed-consumer.mjs dist
BACKUP_SCREENSHOTS="$axe_root/zoned" BACKUP_USE_ZONE=1 BACKUP_ANGULAR_VERSION=22.3.3 \
  npm exec -- node scripts/backup-packed-consumer.mjs dist
```

Dispatch the Android workflow on `feature/backup-ui-suite` and enable
`receipt_benchmark` and `enrolled_biometrics` to repeat those cases. Keep
`legacy_heap_stress` separate when determining the mandatory pass status.
