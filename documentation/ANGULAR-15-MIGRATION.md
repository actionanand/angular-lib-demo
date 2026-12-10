# Angular 15 migration

Versions 15.0.0 and 15.0.1 are historical compatibility releases for Angular 15.2.x starting at 15.2.10. Angular 15 is out of support. Angular's historical Node.js range is `^14.20.0 || ^16.13.0 || ^18.10.0`. The current locked workspace requires Node.js `^18.10.0`; use Node.js 18.20.8 to match `.nvmrc`. [Angular compatibility matrix](https://angular.dev/reference/versions)

- [Angular 14 baseline](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source branch](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)

## Workspace changes

- Upgrade Angular framework and compiler packages to 15.2.10, CLI and DevKit to 15.2.11, ng-packagr to 15.2.2, TypeScript to 4.9.5, and Zone.js to 0.13.3. Keep RxJS 7.8.2 and tslib 2.9.1.
- Run the official Angular CLI and core migration schematics from the 14.2 versions. CLI updates test discovery, drops Browserslist files that matched the Angular default, and sets the TypeScript target to ES2022 with `useDefineForClassFields: false`. Core schematics require no source changes.
- Keep NgModule bootstrapping, scoped entry points, selectors, styles, and forms integration. All four production libraries use partial Ivy and declare Angular peers in the 15.2 patch line starting at 15.2.10. Input originally used svg-icon `^15.0.0` as a peer; the 15.0.1 patch requires `^15.0.1`.
- Build the libraries in the order svg-icon, md-input, input, bg-svg, followed by the demo. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## Dependency review after initial migration

Removed the inherited `browserslist` override for `node-releases@2.0.44`. The nested Browserslist 4.29.6 instances declare `^2.0.64`, while the root Browserslist 4.21.5 declares `^2.0.8`. The lockfile now resolves both to 2.0.64 (Node.js >=18), without an override. The integrity and engine metadata were cross-checked against the [Apache Airflow lockfile](https://apache.googlesource.com/airflow/+/refs/heads/main/airflow-core/src/airflow/ui/pnpm-lock.yaml). The workspace engine is consequently restricted to the Angular-supported Node.js 18 range; the library Angular peer ranges are unchanged. The lockfile was updated structurally; registry access was unavailable in the review environment, so a fresh `npm ci`, `npm run release:prepare`, and archive/consumer revalidation on Node.js 18 are required before treating the corrected tree as validated.

## Build and test

```bash
npm ci
npm run release:prepare
```

Set `CHROME_BIN` if Karma needs an explicit Chrome path. The release script runs production builds and headless tests and creates the four npm archives in `dist/`. Install all four archives into a separate Angular 15.2.10 application and verify a production NgModule build against the installed packages.

Before the dependency review above, the clean install and all five production builds passed on Node.js 16.20.2 with npm 8.19.4. All 17 ChromeHeadless tests passed across svg-icon (7), md-input (2), input (3), bg-svg (1), and the demo (4). There is no lint target. Archive inspection and the four npm publish dry runs passed.

The isolated consumer installed the four exact archives together and built in production with no workspace aliases. Both the workspace demo and isolated consumer passed the same Chrome smoke checks for routing, form validation, focus styling, SVG rendering, and browser errors.

The historical toolchain includes deprecated dependencies. npm audit reported 67 findings in the full graph (5 critical, 19 high, 40 moderate, 3 low) and 8 in the production graph (4 high, 4 moderate).

The following checksums describe the original 15.0.0 migration artifacts only. Do not reuse them for 15.0.1. Regenerate and verify the new tarballs and checksums before publication.

| Archive in `dist/` | SHA-256 |
| --- | --- |
| `ng-ar-svg-icon-15.0.0.tgz` | `cf5fc1fc975fa750b03c776bdb642b42a3fdcf885e100066a7b1fff3c7007233` |
| `ng-ar-md-input-15.0.0.tgz` | `7a480737f415d4e88f6b1e69a8be692ee3a0dc09b8a54454bfa3e33fcc156a63` |
| `ng-ar-input-15.0.0.tgz` | `c5002d462ff0f79c73ec204a1727a971877728ab0a16e47193a94c2d77128b8f` |
| `ng-ar-bg-svg-15.0.0.tgz` | `406d387133dfb0df9383fcc9d2ab88e8953ace44d5b2b14cb7fd9734edea5b71` |

## Publish 15.0.1

Version 15.0.0 has already been published according to the maintainer. Do not republish it or move its Git tag. The next patch is 15.0.1 for all four packages. Its source changes are prepared, but fresh validation and publication are pending.

Use Node.js 18.20.8. Rebuild and test before generating new tarballs; do not reuse the 15.0.0 archives. Verify 15.0.1 is not already published for each package, perform a consumer smoke test using the four new archives, inspect the package manifests and run publish dry runs before actual publication.

```bash
nvm install
nvm use
npm ci
npm run release:prepare
npm whoami
```

Publish the exact validated archives in dependency order. If authentication fails or a version already exists, stop and inspect the registry before resuming.

```bash
npm publish ./dist/ng-ar-svg-icon-15.0.1.tgz --access public --tag angular-15
npm publish ./dist/ng-ar-md-input-15.0.1.tgz --access public --tag angular-15
npm publish ./dist/ng-ar-input-15.0.1.tgz --access public --tag angular-15
npm publish ./dist/ng-ar-bg-svg-15.0.1.tgz --access public --tag angular-15
```

Verify all four registry versions and install them together in a fresh Angular 15.2.10 consumer. Once all four pass validation, promote them to `latest` while retaining `angular-14` and `angular-15`.

```bash
for lib in svg-icon md-input input bg-svg; do
  npm view "@ng-ar/$lib@15.0.1" version peerDependencies || break
done
# Run only after all four registry versions and consumer checks succeed.
for lib in svg-icon md-input input bg-svg; do
  npm dist-tag add "@ng-ar/$lib@15.0.1" latest || break
done
for lib in svg-icon md-input input bg-svg; do
  npm dist-tag ls "@ng-ar/$lib"
done
```

After verification, create the annotated `v15.0.1` tag on the exact validated source commit, if the tag is not already present. Do not overwrite `v15.0.0`.

```bash
git tag --list v15.0.1
git ls-remote --tags origin refs/tags/v15.0.1
git tag -a v15.0.1 <validated-source-commit> -m "Angular 15 compatibility patch 15.0.1"
git push -u origin upgrade/angular-15 refs/tags/v15.0.1
```
