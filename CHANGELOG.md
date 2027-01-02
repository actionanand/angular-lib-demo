# Changelog

## Backup & Restore suite 22.3.6

- Align all four npm packages and their exact intra-suite dependency pins at 22.3.6. Include the 22.3.5 candidate fixes.
- Resolve published AR Dropbox Sync 1.6.3 in both Android bridges, inheriting native schedule reconciliation, network recovery, waiting notification and transfer-finishing improvements.
- No additional Angular API, backup format or host adapter changes relative to 22.3.5.

## Backup & Restore suite 22.3.5

- Route Dropbox password setup conflicts into review, unlock or explicit recovery of a verified empty history. Preserve unresolved upload receipts.
- Verify interrupted browser uploads independently of changes to Dropbox history. Require a fresh history review before another write and only offer abandonment for an absent receipt and an unchanged listing.
- Use a shared blocking overlay for foreground backup work and show phases reported by the engines. Keep native background operations and their own controls.
- Display requested password rules with live feedback, keep historical unlock compatible and show a mismatch message only when passwords differ.

## Backup & Restore suite 22.3.4

- Align the four npm packages at 22.3.4 and resolve published AR Dropbox Sync 1.6.2 in both Android bridges.
- Inherit native recovery of waiting backup notifications after transient observer failures, including backoff, original schedule deadlines and dismissal. WorkManager continues to own backup execution and retries.

## Backup & Restore suite 22.3.3

- Refresh Manual Backup biometric eligibility when native credential work settles and discard stale responses after the observation or host authorization changes.
- Update Dropbox biometric eligibility on native operation changes, scoped to the current reset review and session.
- Clear expired, revoked and consumed Android biometric verification in both reset flows. Require a fresh native prompt if the user selected biometric reset. Dropbox still requires explicit confirmation of the reviewed destructive action.
- Keep all four suite packages aligned at 22.3.3 and both Android bridges on Maven Central 1.6.1. Preserve the 22.3.2 opt-in encrypted-only restore policy.

## Backup & Restore suite 22.3.2

- Add optional authenticated-only restore and Manual Backup filename extension filtering with Maven Central 1.6.1. Preserve permissive restore by default.

## Backup & Restore suite 22.3.1

- Coordinate the four package versions and exact intra-suite dependencies at 22.3.1. Preserve the existing runtime API, zoneless compatibility, wire formats and Maven 1.6.0 Android dependency.
- Retain detailed installation, configuration, defaults, supported values, security and theme documentation; add direct per-package README homepages and a standalone manual-panel customization example.
- Verify every packed README against its source and publish a checksum manifest alongside the archived candidates. Check public registry README metadata and the npm website separately; use direct publishing when account policy permits.

## Backup & Restore suite 22.3.0

- Align `@ng-ar/backup-ui`, `@ng-ar/backup-core`, `@ng-ar/manual-backup` and `@ng-ar/dropbox-sync` at 22.3.0. The combined install resolves all three engine packages transitively.
- Recover abandoned private Android staging after process death and retain completed read-only share copies for Android-managed grants.
- Keep a workspace's native file lock held when another workspace opens in the same process and a separate process scans for orphaned staging.
- Exercise expiration of real Maven biometric reset grants for Manual Backup and Dropbox in the enrolled Android fixture.
- Keep Manual Backup's native biometric proof bound to the original password submission when a duplicate submission is rejected.
- Report low legacy Android heap headroom as a size error when it can be detected before a known large bridge allocation. Keep the existing configurable size ceilings.
- Run the API 26 probe and normal legacy compatibility coverage independently of the optional near-ceiling heap stress test.
- Prepare `@ng-ar/dropbox-sync` 22.3.0 with a `/headless` entry point and Maven Central 1.6.0 for Android. Existing package-root imports and the Dropbox panel remain available.
- Add opt-in Android file-backed manual transfers, coordinated credential commits for native hosts, and optional native biometric reset for the independent manual and Dropbox credentials.
- Keep password visibility buttons in the input rectangle across both backup panels.
- Share the browser wire codec, password policy and dataset operation gate through `@ng-ar/backup-core`.

## 22.0.1

- Migrate the remaining template inputs in SVG Icon, Popover, Dropdown, Select and Toggle to signals. Existing imperative accessors remain available.
- Use native class and style bindings in Popover and expose its template close event through `output()`. The public close stream retains its completion behavior.
- Preserve forms integration and verify that programmatic writes stay silent on the CVA and selection outputs.
- Schedule Dropdown option assignments in zoneless apps, including explicit reassignment of the same array after a mutation.
- Reconnect Popover's template output and triggers when callers replace its public close emitter. Clean up the bridge on replacement and destruction.
- Use Angular's default change detection throughout production and in the test fixtures. Replace decorator queries and the router testing module.
- Improve Home demo button contrast and preserve the single Directives input focus border.

## 22.0.0

- Upgrade all nine standalone libraries and the demo to Angular 22.
- Adopt signal-based bindings and queries, functional injection, Service decorators, and Signal Forms.
- Build release libraries at the Angular 22.0.0 compatibility floor and validate the workspace on Node.js 22, 24, and 26.

## 21.0.0

- Upgrade all nine standalone libraries and the static demo to Angular 21.2.
- Adopt default zoneless behavior and move all ten test targets to Vitest with Playwright Chromium.
- Remove the workspace Zone.js dependency.

## 20.0.0

- Upgrade the nine standalone libraries and the static demo to Angular 20.3.
- Adopt stable zoneless change detection in the demo and native CSS Popover motion.
- Keep the library forms, overlays and programmatic state usable with Zone.js and zoneless change detection.

## 19.0.0

- Upgrade all nine packages and the static demo to Angular 19.2.
- Replace library NgModule wrappers with standalone imports and explicit SVG providers.
- Adopt stable signals selectively and retain Popover contours, forms, keyboard interactions and virtual scrolling.

## Popover 18.1.0

- Add an opt-in bordered surface with a continuous arrow contour and shared background, border and shadow.
- Add live arrow visibility to panels and triggers, with scoped overrides for shared panels.
- Add optional arrows to service overlays in all four resolved directions and retain the existing width, offset and color controls.

## 18.0.0

- Upgrade all nine packages and the demo to Angular 18.2.14 and TypeScript 5.5.4.
- Adopt standalone declarations and built-in control flow while retaining the public compatibility NgModules.
- Bootstrap the demo with standalone providers and load its six routes on demand using the Angular application builder.

## 17.0.0

- Upgrade all nine packages and the demo to Angular 17.3.12, CDK 17.3.10 and TypeScript 5.4.5.
- Keep NgModules, partial Ivy, Zone.js change detection, and the existing Pages browser builder.
- Prepare the nine archives for manual publication under `angular-17`.

## 16.0.0

- Upgrade all nine packages and the demo to Angular 16.2.12, CDK 16.2.14 and TypeScript 5.1.6.
- Keep NgModules, partial Ivy, demo routes and the Popover arrow regressions.
- Prepare all nine archives for manual publication under `angular-16`.

## Popover 15.1.3 (unreleased)

- Recalculate arrow styles when the color input changes; refresh styles before portal attachment and mark OnPush views when positions change.
- Preserve the shared surface CSS variable and explicit panel/trigger color overrides.
- Validate the actual visible arrow border in browser regression tests, including updates to an open panel and reopening.
- No other library versions or peer dependencies change.

## Popover 15.1.2 (unreleased)

- Match the default directional arrow to a white surface and support custom themes via `--ar-popover-background`.
- Preserve explicit `arPopoverArrowColor` overrides, positioning, overlap and the existing public API.
- Use the shared color in all directive-based demo panels and add regression coverage for default, themed and explicit arrow colors.
- No other library versions or peer dependencies change.

## Angular 15 demo links and build correction (unreleased)

- Fix strict template compilation in the custom toggle demo by passing a boolean to `arToggleAction`; correct the README example as well.
- Add the hosted demo URL to every package README and npm homepage metadata.
- Prepare patch releases: svg-icon, md-input, input and bg-svg 15.0.2; popover 15.1.1; dropdown, select, toggle and directives 15.0.1. No library runtime behavior or peer dependency constraints change.
- Publish only after successful validation. Existing npm versions are immutable.

## Angular 15 library expansion (unreleased)

- Add `@ng-ar/dropdown`, `@ng-ar/select`, `@ng-ar/toggle` and `@ng-ar/directives` 15.0.0.
- Extend `@ng-ar/popover` to 15.1.0 with typed service-based text, template and component content and close results; preserve directive-based API.
- Add dedicated demos, tests, usage guides and all-nine-library CI scripts. Correct invalid increment expressions in existing Popover test templates.
- Validation and npm publication are pending.

## Popover 15.0.0 (unreleased)

- Add `@ng-ar/popover`, a CDK-backed library, with examples, usage documentation, unit tests and workspace build/pack integration.
- Preserve the existing four libraries at 15.0.1. Publication and integration validation are pending.

## 15.0.1 (unreleased)

- Remove the inherited Browserslist override and resolve its declared node-releases dependency without an override.
- Align workspace development and CI with Node.js 18.20.8 and the Node.js 18 engine range.
- Bump all four npm libraries to 15.0.1 and require svg-icon ^15.0.1 in the input library.
- Update installation and release documentation. Angular framework versions, public NgModule APIs and Angular peer ranges are unchanged.
- Fresh build, test, tarball and consumer validation are required before publication.

## 15.0.0

- Upgrade the four libraries and demo to Angular 15.2.10 and TypeScript 4.9.5.
- Keep NgModule bootstrapping, public package entry points, and partial Ivy compilation. The input library now requires svg-icon 15 as a peer.

Version 15.0.0 targets Angular 15.2.10 through the end of the 15.2 patch line. Angular 15 is a historical compatibility release and is out of support. The original migration was validated using Node.js 16.20.2; the workspace runtime was updated in 15.0.1.

## 14.0.0

- Upgrade the four libraries and demo to Angular 14.2.12, keeping their NgModules and public APIs.
- Build against local packages by their public scoped names. The input library uses svg-icon 14 as a peer.
- Package libraries using partial Ivy with typings, README files and MIT licenses.
- Add workspace build, test, packaging and release preparation commands.

Version 14.0.0 is a historical compatibility release for Angular 14.2.12 through the end of the 14.2 patch line. Angular 14 is no longer officially supported. Angular builds with Node.js `^14.15.0 || ^16.10.0`. Use Node.js 16.20.2 for local development.
