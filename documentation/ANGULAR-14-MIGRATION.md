# Angular 14 migration

This historical compatibility release targets Angular 14.2.x starting at 14.2.12. Angular 14 and the Node.js versions in its compatibility range are out of support. Use Node.js 16.20.2 for this workspace. The historical supported range is `^14.15.0 || ^16.10.0`. [Angular compatibility matrix](https://angular.dev/reference/versions)

- [Angular 13 baseline](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)

## Migration and package layout

1. Set Angular framework and compiler packages to 14.2.12, CLI and DevKit to 14.2.13, ng-packagr to 14.2.2, and TypeScript to 4.8.4. Regenerate the lockfile and use `npm ci` to verify the dependency graph.
2. Run the installed Angular 14 update schematics for CLI 13.3.7 and core 13.0.3. The CLI migration removes `defaultProject` and sets the TypeScript target to ES2020. The core migrations require no source changes. The demo keeps NgModule bootstrapping.
3. Upgrade RxJS to 7.8.2, Zone.js to 0.12.0, tslib to 2.9.1, Jasmine to 4.6.1, Karma to 6.4.4, and the GitHub Pages builder to 1.0.7. Pin Browserslist's transitive `node-releases` data to 2.0.44 because later releases require Node.js 18.
4. Resolve the scoped library names to their local build output. Remove the published Angular 13 svg-icon dependency from the workspace. The input library declares `@ng-ar/svg-icon` at `^14.0.0` as a peer, so installations of the public package use the registry version and clean workspace installations can proceed before release.
5. Build each library with partial Ivy and package its README, MIT license, public declarations, exports, and compiled component styles. The Angular Package Format source maps embed source text from the public repository.

Build in the order svg-icon, md-input, input, bg-svg, then ngx-testing-app. Only input depends on another workspace library. The production demo uses `/angular-lib-demo/` as its base href.

## Validation and release preparation

Run the following commands from the workspace root with Chrome installed. Set `CHROME_BIN` if Karma needs an explicit browser path.

```bash
npm ci
npm run release:prepare
npm whoami
```

`release:prepare` runs all production builds and headless suites, then creates the four tarballs in `dist/`. Check the tarballs' manifests, public declarations, bundled styles, partial Ivy declarations and checksums. Install all four tarballs together into a separate Angular 14.2.12 application and build it in production with NgModule imports.

Validation on Node.js 16.20.2 and npm 8.19.4 passed for the clean install, five production builds, and all 17 headless Chrome tests. The test counts were svg-icon 7, md-input 2, input 3, bg-svg 1, and ngx-testing-app 4. The demo and isolated consumer both passed browser checks for the home route, form controls, focus styling, native email validation, background and inline SVGs, and console errors. Reactive forms validation passed for both input wrappers in the unit tests. The isolated build installed the four archives together and resolved the library names from installed npm packages. All four publish dry runs passed.

There is no lint target in this workspace. As of December 10, 2026, npm audit reported 66 affected dependencies in the full workspace (5 critical, 20 high, 38 moderate, 3 low) and 8 in the production dependency graph (4 high, 4 moderate). The historical Angular 14 toolchain still includes deprecated transitive dependencies.

| Archive in `dist/` | SHA-256 |
| --- | --- |
| `ng-ar-svg-icon-14.0.0.tgz` | `54db18167430ebc5b8c57a3b265df635f2c801b29c018fa7932baeecf3a2159a` |
| `ng-ar-md-input-14.0.0.tgz` | `f14e07694a87edafd9ca11444f61a526acba3a7be0ac8bee86dc8842cf7d5c0a` |
| `ng-ar-input-14.0.0.tgz` | `dee6f4686ba985074c7b51deadd6e376ade6a4ee4346e15ca0986a586e3ebeb0` |
| `ng-ar-bg-svg-14.0.0.tgz` | `a6c321481c729bbc65d22d00521d046e990e2483f18c85eb9d86b18ac9e59771` |

## Publication

Publication awaits an authenticated npm account with write access to all four packages. The registry showed no existing `14.0.0` versions. Existing `latest` tags were svg-icon `13.0.4`, md-input `13.0.3`, input `13.0.4`, and bg-svg `13.0.2`.

Check registry versions and tags again before publishing. If a version already exists, inspect it and skip its publish command. Use the exact validated archives and publish svg-icon before input.

```bash
npm publish ./dist/ng-ar-svg-icon-14.0.0.tgz --access public --tag angular-14
npm publish ./dist/ng-ar-md-input-14.0.0.tgz --access public --tag angular-14
npm publish ./dist/ng-ar-input-14.0.0.tgz --access public --tag angular-14
npm publish ./dist/ng-ar-bg-svg-14.0.0.tgz --access public --tag angular-14
```

After publishing, run `npm view @ng-ar/<package>@14.0.0 version peerDependencies` and `npm dist-tag ls @ng-ar/<package>` for each package. Confirm `angular-14` points to `14.0.0` and compare `latest` with the recorded values. Install the four versions from the registry in a fresh Angular 14.2.12 app and repeat the consumer build.

Once publication and verification succeed, check for an existing `v14.0.0` tag locally and on the remote. Create the annotated tag on the validated source commit and push it with the upgrade branch.

```bash
git tag --list v14.0.0
git ls-remote --tags origin refs/tags/v14.0.0
git tag -a v14.0.0 <validated-source-commit> -m "Angular 14 compatibility release"
git push origin upgrade/angular-14 refs/tags/v14.0.0
```
