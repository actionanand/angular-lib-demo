# Angular 15 migration

Version 15.0.0 is a historical compatibility release for Angular 15.2.x starting at 15.2.10. Angular 15 is out of support. The historical Node.js range is `^14.20.0 || ^16.13.0 || ^18.10.0`. Use Node.js 16.20.2 to match `.nvmrc`. [Angular compatibility matrix](https://angular.dev/reference/versions)

- [Angular 14 baseline](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source branch](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)

## Workspace changes

- Upgrade Angular framework and compiler packages to 15.2.10, CLI and DevKit to 15.2.11, ng-packagr to 15.2.2, TypeScript to 4.9.5, and Zone.js to 0.13.3. Keep RxJS 7.8.2 and tslib 2.9.1.
- Run the official Angular CLI and core migration schematics from the 14.2 versions. CLI updates test discovery, drops Browserslist files that matched the Angular default, and sets the TypeScript target to ES2022 with `useDefineForClassFields: false`. Core schematics require no source changes.
- Keep NgModule bootstrapping, scoped entry points, selectors, styles, and forms integration. All four production libraries use partial Ivy and declare Angular peers in the 15.2 patch line starting at 15.2.10. Input uses svg-icon `^15.0.0` as a peer.
- Build the libraries in the order svg-icon, md-input, input, bg-svg, followed by the demo. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## Build and test

```bash
npm ci
npm run release:prepare
```

Set `CHROME_BIN` if Karma needs an explicit Chrome path. The release script runs production builds and headless tests and creates the four npm archives in `dist/`. Install all four archives into a separate Angular 15.2.10 application and verify a production NgModule build against the installed packages.

The clean install and all five production builds passed on Node.js 16.20.2 with npm 8.19.4. All 17 ChromeHeadless tests passed across svg-icon (7), md-input (2), input (3), bg-svg (1), and the demo (4). There is no lint target. Archive inspection and the four npm publish dry runs passed.

The isolated consumer installed the four exact archives together and built in production with no workspace aliases. Both the workspace demo and isolated consumer passed the same Chrome smoke checks for routing, form validation, focus styling, SVG rendering, and browser errors.

The historical toolchain includes deprecated dependencies. npm audit reported 67 findings in the full graph (5 critical, 19 high, 40 moderate, 3 low) and 8 in the production graph (4 high, 4 moderate).

| Archive in `dist/` | SHA-256 |
| --- | --- |
| `ng-ar-svg-icon-15.0.0.tgz` | `cf5fc1fc975fa750b03c776bdb642b42a3fdcf885e100066a7b1fff3c7007233` |
| `ng-ar-md-input-15.0.0.tgz` | `7a480737f415d4e88f6b1e69a8be692ee3a0dc09b8a54454bfa3e33fcc156a63` |
| `ng-ar-input-15.0.0.tgz` | `c5002d462ff0f79c73ec204a1727a971877728ab0a16e47193a94c2d77128b8f` |
| `ng-ar-bg-svg-15.0.0.tgz` | `406d387133dfb0df9383fcc9d2ab88e8953ace44d5b2b14cb7fd9734edea5b71` |

## Publish

The initial registry check found no `15.0.0` release for any of the four packages. All four had `latest` and `angular-14` at `14.0.0`. Publication is pending npm authentication. The GitHub remote also requires authenticated push access.

Recheck the registry before publishing and use the exact validated archives. If an exact version already exists, verify it and skip its publish command. Publish svg-icon before input.

```bash
npm login
npm whoami
npm publish ./dist/ng-ar-svg-icon-15.0.0.tgz --access public --tag angular-15
npm publish ./dist/ng-ar-md-input-15.0.0.tgz --access public --tag angular-15
npm publish ./dist/ng-ar-input-15.0.0.tgz --access public --tag angular-15
npm publish ./dist/ng-ar-bg-svg-15.0.0.tgz --access public --tag angular-15
```

For each package, check `npm view @ng-ar/<package>@15.0.0 version peerDependencies` and `npm dist-tag ls @ng-ar/<package>`. Confirm `angular-15` points to `15.0.0` and compare existing tags with the values above. Install the four registry releases together in a fresh Angular 15.2.10 consumer and repeat the production build.

After verification, check for an existing tag and create an annotated `v15.0.0` on the commit used to build the archives. Push the branch and tag with GitHub access.

```bash
git tag --list v15.0.0
git ls-remote --tags origin refs/tags/v15.0.0
git tag -a v15.0.0 <validated-source-commit> -m "Angular 15 compatibility release"
git push -u origin upgrade/angular-15 refs/tags/v15.0.0
```
