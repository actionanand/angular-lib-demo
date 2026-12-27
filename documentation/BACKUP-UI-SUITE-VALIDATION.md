# Backup UI suite validation for Maven 1.6.0

Reviewed baseline `36f622e124d42be65f49979dcacc10bf558550d6` on
`feature/backup-ui-suite`. Package source commit
`af8a5cad6d8ebec105fd9dd03e7afae09098ebd7` and checksum/benchmark fixture
commit `6df54c5d30383507dcf4677ea7e4840034242a17`. The final hosted fixture source is `caabbe61b592665722eb655735233e4200bf5bf5`.

## Candidate archives

The candidate versions are Backup Core 22.0.0, Manual Backup 22.0.0, Dropbox
Sync 22.3.0 and Backup UI 22.0.0. The official npm registry returned 404 for
each exact version before the work. The archives are in
`dist/backup-maven160/release/packages`. The LF-terminated
[SHA-256 manifest](BACKUP-UI-SUITE-SHA256SUMS) identifies all four archives.

The Angular minimum compiler was 22.0.0 with Partial-Ivy. The inventory check
compared each packaged README and checked the two Android manifests, consumer
rules and Maven 1.6.0 dependencies. Fixtures and tests are excluded. npm
resolved the three engine packages transitively with Backup UI as the consuming
application's only direct suite dependency. Capacitor discovered both plugins
once in the packed consumer.

## Executed checks

| Check | Result |
| --- | --- |
| Production libraries and demo | All production library builds and the demo production build passed in WSL2 |
| Angular unit and browser suite | 172 tests passed across 28 files |
| npm production audit | Zero production vulnerabilities |
| Packed Angular 22.0.0 zoneless | Real browser workflow and nine axe scans passed with zero violations |
| Packed Angular 22.3.3 with Zone.js | Real browser workflow and nine axe scans passed with zero violations |
| Native JVM lifecycle and staging | The six existing document checks and the new bounded file staging checks passed |
| Maven binary identity | Decompiled the published AAR with javap and checked the tagged source. Verified the published AAR and both original JARs on the packed consumer debug/release classpaths, plus the original AAR on both bridge compile classpaths |
| Local exact Gradle fixtures | Both final packed APKs built successfully. R8 ran on the release fixture. The APK manifests declare API 26 minimum and SDK 36 target. Both APKs and their checksum manifest are stored alongside the validation logs |
| Hosted API 35 | Both final matrix jobs completed the debug and minified synthetic paths, including file-backed manual restore, process restart and WorkManager. The extended job remained red because its separate legacy memory probe ran out of memory |
| Hosted API 26 | Headless backup, unchanged sync, preview and restore passed with 135,307,605 stored bytes in the package source workflow. The final extended job did not enter its API 26 step after the legacy probe failure. The packaged production sources were the same |
| System document save and picker on 1.6.0 | Hosted API 35 debug saved exact bytes through Android DocumentsUI, rejected cancellation after provider close, retired a cancelled chooser, and reopened, decoded and read back the exact file |
| Enrolled-emulator biometric reset | Unverified. The synthetic APK coverage is independent of enrolled Android biometric authentication |

Check the [base integration workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/51999266462)
and [package source workflow](https://github.com/actionanand/angular-lib-demo/actions/runs/52073904442).
The baseline's debug and release builds reached `:app:verifyBackupMaven`.
The failure was ambiguous AGP secondary artifacts for the local Capacitor
library. Artifact views now filter to external modules and request the
original archive type. The older packed browser run failed the eye-toggle geometry assertion. The grid overlay positions the control, and the hosted browser passed after the assertion measured both rectangles in a single layout frame with the original bounds.

The initial local Gradle cache had missing immutable files after prior disk
cleanup. A fresh cache reused the installed Gradle distribution, JDK and SDK.
One retry corrected PowerShell argument quoting. An intermediate Angular
validation used an earlier test mock signature and failed test compilation.
The final candidate uses typed bridge mock options. The local API 35 boot
attempt stopped before Android started because the retained image is missing
`kernel-ranchu`. No replacement local image or AVD was created.
A later hosted attempt reached Maven Central's HTTP 429 response before the
independent build. Subsequent jobs run serially and can retry the same fixture
once for that response. The first benchmark attempt also exposed the emulator
action's line-by-line execution of a folded YAML command. The final workflow
launches a checked-in shell script as a single command. The next trial completed both API 35 smoke runs. It reached Android DocumentsUI but timed out finding its Save control. The original benchmark emitted its start marker and exceeded 420 seconds without returning samples. The retry uses the platform Save resource ID, preserves chooser diagnostics, separates the file and byte-array probes into distinct processes, and emits completed measurements immediately.

The final workflow passed the packed Angular and JVM jobs. The API 35 repeat also passed. The extended API 35 job passed backup, restore, WorkManager and DocumentsUI before its legacy memory probe failed. This report records the already-tested source and does not trigger another fixture run. [Final GitHub Actions run](https://github.com/actionanand/angular-lib-demo/actions/runs/52077272062)

## Synthetic manual size probe

The fixture generates 10,000 transaction records spanning synthetic accounts,
wallets and categories, with generated JPEG receipt attachments. It targets
approximately 64, 129 and 192 MiB. It records encrypted stored sizes with
compression on and off, SHA-256 equality, encode/decode duration, sampled Java
heap and process PSS, and sizes of the visible staging/output files. The
legacy comparison uses the compressed byte-array path near its 64 MiB cap.
File-backed native measurement cannot establish a WebView or system-wide
peak. Temporary sizes are measured at defined checkpoints.

The headless API 35 benchmark returned six matching file round trips. The legacy byte-array probe ran in a fresh process and reported `OutOfMemoryError` on the approximately 64 MiB dataset. It did not return a size or heap sample. [Hosted benchmark results](https://github.com/actionanand/angular-lib-demo/actions/runs/52077272062/job/161025459330)

| Dataset | Compression | Stored bytes | Stored / original | Encode / decode (ms) | Java heap (MiB) | Process PSS (KiB) | Retained files at sample (bytes) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 64 MiB | On | 49,101,587 | 73.17% | 5,917 / 2,334 | 6.44 | 60,304 | 232,417,500 |
| 64 MiB | Off | 67,108,248 | 100.00% | 4,522 / 2,118 | 21.32 | 73,460 | 268,430,822 |
| 129 MiB | On | 99,703,854 | 73.73% | 7,519 / 2,606 | 6.44 | 60,536 | 469,861,550 |
| 129 MiB | Off | 135,229,046 | 100.00% | 5,103 / 2,284 | 8.18 | 61,388 | 540,911,934 |
| 192 MiB | On | 148,770,564 | 73.91% | 9,468 / 2,894 | 6.44 | 60,445 | 700,115,182 |
| 192 MiB | Off | 201,290,160 | 100.00% | 5,527 / 2,406 | 16.20 | 68,457 | 805,154,374 |

The retained-file sample includes the synthetic input, copied encrypted file and both verified Maven outputs. It excludes transient codec scratch space. The heap and PSS numbers are samples from the headless process. The test did not measure whole-operation peaks or WebView memory for these datasets. The separate DocumentsUI test verified the packed WebView bridge using a small real file.

| Original bytes | SHA-256 of original and restored bytes, in both compression modes |
| ---: | --- |
| 67,107,163 | `3fe7959eb665c52c989b386c135ae09ee214c999e4bd3f22b2f4ef148e29ce0e` |
| 135,226,921 | `da1cc5141851030c78e3a4b6b85ce3c3301664b475362fec1ab4444f77009f67` |
| 201,287,027 | `e2818c1f88f71269c66bf24542ca20f05e6f7c0f0e9d8f34708c91bd5ad025ee` |

Full observations are retained in `dist/backup-maven160/release/api35-manual-benchmark.json`.

## Changed areas

- `projects/manual-backup` owns bounded native staging, Maven file handles,
  optional coordinated authorization and native manual biometric reset.
- `projects/dropbox-sync` binds native biometric authorization to the verified
  account and exact reset review and preserves durable reset recovery.
- `projects/backup-ui` exposes native progress and opt-in recovery, and keeps
  the existing dialogs, appearance, themes and EN/TA/SA translations.
- `scripts`, `.github/workflows/dropbox-sync-android.yml` and the synthetic
  fixtures add identity verification, native staging checks and Android probes.
  The full diff follows.

<details><summary>Changed files</summary>

~~~text
.github/workflows/dropbox-sync-android.yml
CHANGELOG.md
documentation/BACKUP-UI-MAVEN-160-INTEGRATION.md
documentation/BACKUP-UI-SUITE-SHA256SUMS
documentation/BACKUP-UI-SUITE.md
documentation/MANUAL-BACKUP-MAVEN-BOUNDARIES.md
projects/backup-ui/README.md
projects/backup-ui/src/lib/manual-backup-panel.html
projects/backup-ui/src/lib/manual-backup-panel.ts
projects/backup-ui/src/lib/manual-messages.ts
projects/dropbox-sync/README.md
projects/dropbox-sync/android/src/main/java/io/github/actionanand/ngar/dropboxsync/NativeReviews.kt
projects/dropbox-sync/android/src/main/java/io/github/actionanand/ngar/dropboxsync/NgArDropboxSyncPlugin.kt
projects/dropbox-sync/headless/src/lib/dropbox-sync.service.ts
projects/dropbox-sync/headless/src/lib/native-contracts.ts
projects/dropbox-sync/headless/src/lib/native-transport.ts
projects/dropbox-sync/src/lib/backup-password-components.ts
projects/dropbox-sync/src/lib/messages.ts
projects/dropbox-sync/src/lib/settings-panel.html
projects/dropbox-sync/src/lib/settings-panel.ts
projects/dropbox-sync/testing/android/ManualFileBenchmark.kt
projects/dropbox-sync/testing/android/ManualSuiteFixture.kt
projects/dropbox-sync/testing/android/manual-suite.mjs
projects/dropbox-sync/testing/android/verify-backup-maven.gradle
projects/manual-backup/README.md
projects/manual-backup/android/src/main/java/io/github/actionanand/ngar/manualbackup/ManualFileStaging.kt
projects/manual-backup/android/src/main/java/io/github/actionanand/ngar/manualbackup/NgArManualBackupPlugin.kt
projects/manual-backup/src/lib/manual-backup.service.ts
projects/manual-backup/src/lib/manual-native-boundary.spec.ts
projects/manual-backup/testing/android/ManualDocumentLifecycleChecks.kt
projects/manual-backup/testing/android/ManualFileStagingChecks.kt
scripts/backup-android-ci.sh
scripts/backup-manual-android-benchmark.sh
scripts/backup-manual-document-lifecycle.sh
scripts/backup-manual-document-review.mjs
scripts/backup-ui-browser-review.mjs
scripts/dropbox-android-fixture.mjs
scripts/dropbox-android-headless.sh
documentation/BACKUP-UI-SUITE-VALIDATION.md
~~~

</details>

## Release gates

**NOT READY FOR RELEASE.** Enrolled-emulator biometric success, cancellation,
expiry and revocation at credential commit still need independent end-to-end
validation. Physical Android biometrics, a genuine lower-memory WebView device,
authorized live Dropbox, production-signed upgrades and the CardNest host
integration remain separate unexecuted gates. The red legacy stress case is
recorded separately from the passing Kotlin file runs. Publication and deployment
remain closed.

Disk free at start was 211,563,806,720 bytes on the Windows workspace volume
and approximately 936 GiB on WSL2's ext4 volume. After deleting the temporary Gradle cache, staging inputs, tagged-source copy and WSL validation directories, the Windows free-space reading was 211,327,868,928 bytes. WSL2 again reported about 936 GiB free. The final APKs, four tarballs, their checksums and essential logs were kept.

## Independent review from WSL2

From the repository root with Linux Node and npm active:

```sh
git pull --ff-only https://github.com/actionanand/angular-lib-demo.git feature/backup-ui-suite
git status --short --branch
git diff --check 36f622e..HEAD
git log -5 --oneline
npm ci
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
(cd dist && sha256sum -c ../documentation/BACKUP-UI-SUITE-SHA256SUMS)
axe_root=$(mktemp -d)
axe_archive=$(npm pack axe-core@4.12.0 --pack-destination "$axe_root" --silent)
tar -xzf "$axe_root/$axe_archive" -C "$axe_root" package/axe.min.js
export BACKUP_AXE_PATH="$axe_root/package/axe.min.js"
BACKUP_SCREENSHOTS="$axe_root/zoneless" BACKUP_CAPACITOR_SYNC=1 npm exec -- node scripts/backup-packed-consumer.mjs dist
BACKUP_SCREENSHOTS="$axe_root/zone" BACKUP_USE_ZONE=1 BACKUP_ANGULAR_VERSION=22.3.3 \
  npm exec -- node scripts/backup-packed-consumer.mjs dist
```

See the [migration guide](BACKUP-UI-MAVEN-160-INTEGRATION.md) for the host
configuration and the Android file transport limits.
