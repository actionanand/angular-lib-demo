# Dropbox Sync implementation and validation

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
