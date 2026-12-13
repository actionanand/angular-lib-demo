# Dropbox Sync implementation and validation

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
