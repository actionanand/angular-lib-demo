# Backup & Restore suite validation

Candidate source commit `9ba979f325c44392ed935f789577a7620cc65fc2` on
`feature/backup-ui-suite`, including base implementation `1462810` on `bfed276`.
The [integration guide](BACKUP-UI-SUITE.md)
covers the package graph, public API, previous Dropbox imports, native host setup,
credential lifecycle, legacy decoders and publication order.

## Artifacts

The four review tarballs and package inventories are in
`dist/backup-ui-suite-review/packages`. Both the [tracked checksum
manifest](BACKUP-UI-SUITE-SHA256SUMS) and individual `.sha256` files use LF.

| Package | Version | Tarball bytes |
| --- | --- | ---: |
| `@ng-ar/backup-core` | 22.0.0 | 10,889 |
| `@ng-ar/dropbox-sync` | 22.3.0 | 139,864 |
| `@ng-ar/manual-backup` | 22.0.0 | 25,073 |
| `@ng-ar/backup-ui` | 22.0.0 | 29,216 |

Verify the received tarballs on WSL2:

```sh
cd dist/backup-ui-suite-review/packages
sha256sum -c ../../../documentation/BACKUP-UI-SUITE-SHA256SUMS
```

The archives were built with Angular compiler 22.0.0 and Partial-Ivy. Their
manifests select Angular 22 peers and only the required engine dependencies.
The two native packages include the Android sources, manifests and existing
Maven license attribution. The fixtures, demo, shared checkout and local build
configuration are excluded. Inspect the full changed-file list with:

```sh
git diff --name-status --find-renames bfed276..9ba979f
```

Implementation changes cover the three new packages, Dropbox's secondary entry
point and shared password controls, demo routes, release scripts, Android fixture
and CI, and the project and package configuration. The nine unrelated Angular
libraries and Maven 1.5.0 are outside the source diff.

## Web and package results

| Check | Result |
| --- | --- |
| Workspace production libraries and demo | Built successfully on Node 24.16.0 |
| Chromium regression tests | 155 passed, 0 failed, 0 skipped across 27 test files. Includes 91 Dropbox, 7 manual and 2 suite tests |
| Packed UI at Angular 22.0.0 | Independent zoneless app, synthetic manual save and restore, 9 axe scans with 0 violations |
| Packed UI at Angular 22.3.3 | Independent explicit Zone.js app, same browser flow, 9 axe scans with 0 violations |
| Packed installs at Angular 22.1.0 and 22.2.0 | Independent package resolution, public imports and alias identity passed |
| Packed Dropbox root and `/headless` | Same service and panel identities where reexported. Verified backup, deduplication and restore in zoneless and Zone.js consumers at 22.0.0 and 22.3.3 |
| Independent Node package imports | Passed on Node 22.23.1, 24.16.0 and 26.15.1 |
| Capacitor 8.7.1 add and sync | Both transitive bridges discovered once in a consumer declaring only `@ng-ar/backup-ui` directly |
| Production npm audit | 0 vulnerabilities |

The suite covered combined, manual-only and Dropbox-only configurations, light
and dark themes, English, Tamil and Sanskrit, and 320–1440 px viewports. The
browser flow verified keyboard focus restoration after Escape, password setup,
the in-field password visibility controls, right-aligned Continue, circular
close control, one prepared file, download and transactional replacement. Browser sharing and
cancelled share status were exercised with mocked platform APIs. Actual OS share
destinations remain device-dependent. Review screenshots are in
`dist/backup-ui-suite-review/packed-screens-min` and `packed-screens-current`.

The shared codec verified exact decoded payloads for synthetic transactions
(283,338 bytes), locations (235,324 bytes) and JPEG receipt data (1,511,700 bytes).
Their compressed encrypted sizes were 16,384, 20,081 and 1,135,793 bytes
respectively. The Dropbox protocol suite also verified legacy formats and
incompressible encrypted samples. The large native test used synthetic storage.

## Android results

Capacitor debug and R8-minified APKs built with Java 21, API 36 compile SDK and
Maven 1.5.0. The local API 35 image used System WebView 124.0.6367.219. The manual
fixture used the packed libraries, the Maven Keystore manager and synthetic
data. Two consecutive debug reruns and one minified run passed native-to-browser
decoding, browser-to-native replacement, manual historical restore, Activity and
process recreation, Keystore persistence, Dropbox reset and renewed review,
and WorkManager backup without a WebView. The latest UI-only adjustments were
retested in Chromium. The Android runs covered the preceding engine candidate
and its packed native bridges.

| Passing Android run | Reset confirmation | Renewed reset confirmation |
| --- | ---: | ---: |
| Debug trial 2 | 5,249 ms | 3,741 ms |
| Debug trial 3 | 5,462 ms | 4,104 ms |
| R8-minified release | 2,035 ms | 1,170 ms |

An initial fixture build loaded a manual dependency ahead of Angular's JIT
compiler and stopped before Angular bootstrap. A subsequent fixture run exposed
a missing allowlist entry for the new sanitized completion marker. The source
commit includes both fixture fixes. A later debug trial reached manual suite
completion and then received `cancelled` during the Dropbox detached
replacement stage. This is recorded separately from the manual backup result.
The two succeeding debug runs exercised the same scenario. Its intermittent
cancellation remains unexplained.

API 26 passed a native headless backup, unchanged sync, preview and transactional
restore with 135,307,605 stored bytes. That emulator reported no installed
WebView provider. The WebView fixture was therefore unexecuted on API 26. API
33, 34 and 36 device images were unavailable. Release review still needs
Android DocumentsUI save and selection, share URI delivery, host PIN and
keyboard behavior on supported physical devices, and dedicated low-memory
testing of the manual WebView path.

## Release gates

- Run authorized live Dropbox testing with a dedicated test app registration,
  test account, registered HTTPS redirect and unique isolated backup directory.
  Use only synthetic data. Exercise fresh connection, encrypted upload,
  unchanged sync, history, replacement and ownership after reconnection.
  Validate interrupted transfers and real upload sessions separately.
- Validate the consuming app's native authorization generation, database
  transaction guards and WorkManager exclusion. A synthetic adapter cannot
  verify a consuming app's PIN or transaction implementation.
- Keep publication on hold pending these checks and independent archive review.
  The [guide](BACKUP-UI-SUITE.md#prepare-and-review-the-packages) includes WSL2
  review and branch push commands for use after approval.
