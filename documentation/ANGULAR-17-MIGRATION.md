# Angular 17 migration

The local and remote `upgrade/angular-17` branch started at `e4a1ce39e6bf6c102725276befdf544baa18890c`, above the Angular 16 migration commit `a5a2521317110e6db9e332188c8bd72411771c30`. To resolve the exact Angular 17 migration commit from this checkout, run `git log -1 --format=%H -- documentation/ANGULAR-17-MIGRATION.md` at the migration tip.

Angular 17 is an unsupported historical compatibility milestone. Angular 17.3 accepted Node.js `^18.13.0 || ^20.9.0`, TypeScript `>=5.2 <5.5` and RxJS `^6.5.3 || ^7.4.0`. The workspace uses Node.js 18.20.8 and TypeScript 5.4.5. [Angular compatibility matrix](https://angular.dev/reference/versions) · [Angular 17 breaking changes](https://github.com/angular/angular/releases/tag/17.0.0)

## Dependencies

| Dependency | Angular 16 baseline | Angular 17 |
| --- | --- | --- |
| Angular framework and compiler-cli | 16.2.12 | 17.3.12 |
| Angular CLI and DevKit build-angular | 16.2.16 | 17.3.17 |
| Angular CDK | 16.2.14 | 17.3.10 |
| ng-packagr | 16.2.3 | 17.3.0 |
| TypeScript | 5.1.6 | 5.4.5 |
| Node.js in `.nvmrc` | 18.20.8 | 18.20.8 |
| RxJS | 7.8.2 | 7.8.2 |
| Zone.js | 0.13.3 | 0.14.10 |
| tslib | 2.9.1 | 2.9.1 |
| Jasmine and Karma | 4.6.1, 6.4.4 | 4.6.1, 6.4.4 |
| Karma Chrome launcher and coverage | 3.2.0, 2.2.1 | 3.2.0, 2.2.1 |
| Karma Jasmine adapter and HTML reporter | 5.1.0, 2.3.0 | 5.1.0, 2.3.0 |
| Jasmine and Node types | 4.6.6, 16.18.126 | 4.6.6, 16.18.126 |
| angular-cli-ghpages | 1.0.7 | 1.0.7 |

npm could not reconcile the Angular 16 builder with TypeScript 5.4.5 when updating the old lockfile in place. The new dependency set was resolved from its manifest in a temporary directory with the existing lockfile format 2 and normal peer resolution.

The clean install passed on Node.js 18.20.8 and npm 10.8.2. Every installed package's Node engine accepts this version. Each Angular framework package has one installed version, 17.3.12. The 16.x DevKit helpers shown by `ng version` are transitive dependencies of the legacy Pages helper. The CLI and production browser builder both resolve their own 17.3.17 DevKit dependencies.

## Official migrations and compatibility changes

The Angular CLI, Core and CDK schematics ran using the official `ng update --migrate-only` option after installing the target packages. [Angular CLI update reference](https://angular.dev/cli/update)

```bash
npx ng update @angular/cli --migrate-only --from 16.2.16 --to 17.3.17 --allow-dirty
npx ng update @angular/core --migrate-only --from 16.2.12 --to 17.3.12 --allow-dirty
npx ng update @angular/cdk --migrate-only --from 16.2.14 --to 17.3.10 --allow-dirty
```

The CLI migration renamed `browserTarget` to `buildTarget` for serve and i18n extraction. The production demo still uses the browser builder and the `/angular-lib-demo/` base href. Core escaped literal scoped package names in six templates using `&#64;`, which keeps their rendered text intact under the Angular 17 parser. The remaining Core checks and the CDK migration needed no source edits. Existing Zone.js imports work with the 0.14 package exports.

The nine package manifests declare Angular framework peers at `~17.3.12`. Popover and Select declare CDK `~17.3.10`. Input continues to depend on svg-icon as a peer, now at `^17.0.0`. NgModules, partial Ivy, public entry points, template bindings, routes, forms, and both regression suites carry forward. The Pages workflow adds `upgrade/angular-17` to the build triggers. Its artifact and deployment conditions still require `main-github`.

## Build and bundle size

The nine production library builds and the production demo passed on Windows. The default worker settings worked, so the Angular 16 worker workaround was unnecessary.

The initial demo bundle increased from 572.44 kB on Angular 16 to 583.44 kB on Angular 17, an increase of 11.00 kB (1.9%). Most of the increase is in the main chunk, which moved from 533.81 kB to 543.85 kB, and the polyfills chunk added 0.97 kB. The 500 kB warning budget remains in effect. The build emitted a warning for exceeding it by 83.44 kB.

## Regression tests and browser checks

| Project | Production build | ChromeHeadless tests passed | Release version |
| --- | --- | ---: | --- |
| svg-icon | Passed | 7 | 17.0.0 |
| md-input | Passed | 2 | 17.0.0 |
| input | Passed | 3 | 17.0.0 |
| bg-svg | Passed | 1 | 17.0.0 |
| popover | Passed | 4 | 17.0.0 |
| dropdown | Passed | 2 | 17.0.0 |
| select | Passed | 1 | 17.0.0 |
| toggle | Passed | 1 | 17.0.0 |
| directives | Passed | 1 | 17.0.0 |
| ngx-testing-app | Passed | 4 | Private demo |

All 26 tests executed in Windows Chrome. The Popover tests verify the actual rendered arrow border, the white fallback and custom surface, open-panel color changes, reopening with overrides, and the service close result. The Dropdown focus-transfer test passed with click selection and focus restoration. The demo navigation test emitted the existing Angular-zone warning and passed.

All six demo routes passed direct navigation, refresh and interaction checks at 1440 × 1000 and 390 × 844. Chrome verified the input controls, SVG output, Popover click, hover and programmatic triggers, the rendered arrow and theme, Popover template data and close result, mouse and keyboard Dropdown selection, focus return, disabled options, tractor actions and outside dismissal, Select search and virtual scrolling, multiple selection, item #42, keyboard and custom toggles, autofocus, ancestor highlighting and pointer tracking. The smoke suite found no console errors, failed requests other than canceled navigations, or horizontal overflow. A separate local check reproduced the Pages HTTP 404 fallback and confirmed that every deep route booted on direct navigation and refresh.

Twelve screenshots are stored outside the repository under `C:/Users/meeta/.codex/visualizations/2026/12/10/01a25ef7-4cbb-7481-8c7c-6b80ca2342bd/angular17-demo`, with one desktop and one mobile capture per route. WSL2 browser checks were performed using Windows Chrome instead. The GitHub Actions run and live Pages verification remain pending the manual push and separate deployment.

## Independent consumer

The disposable Angular 17.3.12 consumer installed all nine exact tarballs together and verified their SHA-512 integrity against its npm lockfile. Its production build passed using public NgModule imports without workspace TypeScript path aliases. That build linked the partial Ivy packages and resolved their declarations, including Input with svg-icon. Separate Angular 17.3 manifests also resolved Popover, Dropdown and Select independently. Each resulting lockfile contained just that one `@ng-ar` package.

## Security audit

| Graph | Angular 16 findings | Angular 17 findings |
| --- | ---: | ---: |
| Full workspace | 71 | 72 (5 critical, 19 high, 44 moderate, 4 low) |
| Production | 9 | 9 (4 high, 5 moderate) |

The four high production findings affect Angular common, compiler, core and router. The moderate findings affect animations, CDK, forms, platform-browser and platform-browser-dynamic. The published packages declare Angular and CDK as peers. Consumer applications supply those versions, and the demo build uses the workspace's locked framework.

The critical findings are in development dependencies or their dependents, including the legacy Pages helper and gh-pages, Piscina, tar, and websocket-driver. npm's suggested routes for those findings require incompatible toolchain changes, a major Pages helper upgrade, or an old CLI downgrade. The workspace uses the latest verified Angular 17.3 framework and builder patches and retains the existing Node and builder requirements. Use the existing Pages workflow in place of the legacy helper and keep the development server local. Resolving Angular advisories requires a supported release line.

## Verified release archives

The archives contain FESM2022 bundles, partial Ivy declarations, package exports, public TypeScript declarations, READMEs and licenses. The Popover license matched its source. Inspection found no bundled Angular or CDK dependency, extra internal package peers, workspace paths in metadata, credential markers, node_modules or demo files. Source maps include source text from the public repository.

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/ng-ar-svg-icon-17.0.0.tgz` | 27674 | `067c44a9fcef440629a164ef1d1d512f3c608cf8347cbb46a51de56e9dabdc86` |
| `dist/ng-ar-md-input-17.0.0.tgz` | 8816 | `63e106a38fe0ce256400f00424bed5c4555cf4bec2cf9f6c49791dafce835d1d` |
| `dist/ng-ar-input-17.0.0.tgz` | 60734 | `5d6d8678851115820873e2d1209020091abdf4528d89dad9b7e783a5bcadf440` |
| `dist/ng-ar-bg-svg-17.0.0.tgz` | 8299 | `63526c1786c6fb6929c720d329402f605c41190c487daf5ff894c2ad567fcf47` |
| `dist/ng-ar-popover-17.0.0.tgz` | 73581 | `3433d8411c5dcbf7b7194d8244300edd46286f96540e07f611e38d3da4473560` |
| `dist/ng-ar-dropdown-17.0.0.tgz` | 17752 | `285be003dbb9c8fe6243f42ed39914b78fe301503b8c39687df8069ed4750326` |
| `dist/ng-ar-select-17.0.0.tgz` | 18465 | `2825b55a840153dcfbd2f889d2487f5a397942790d9d56473b2112c91e0a5af8` |
| `dist/ng-ar-toggle-17.0.0.tgz` | 11686 | `0eb83c5cbfe5ed6023f04829d19e1ae6b2f442a5e40b528a78964e8e77976d65` |
| `dist/ng-ar-directives-17.0.0.tgz` | 13006 | `4f63a44b7544ecdc2517a2df78fdc288087bb3c5e20b93b122d45e56c269cc62` |

## Changed files

```text
.github/workflows/angular-lib-web.yml
angular.json
CHANGELOG.md
documentation/ANGULAR-17-MIGRATION.md
documentation/ANGULAR-UPGRADE-HISTORY.md
package-lock.json
package.json
projects/bg-svg/package.json
projects/bg-svg/README.md
projects/directives/package.json
projects/directives/README.md
projects/dropdown/package.json
projects/dropdown/README.md
projects/input/package.json
projects/input/README.md
projects/md-input/package.json
projects/md-input/README.md
projects/ngx-testing-app/src/app/pages/home/home.component.html
projects/ngx-testing-app/src/app/pages/library-demos/directives-demo.html
projects/ngx-testing-app/src/app/pages/library-demos/dropdown-demo.html
projects/ngx-testing-app/src/app/pages/library-demos/select-demo.html
projects/ngx-testing-app/src/app/pages/library-demos/toggle-demo.html
projects/ngx-testing-app/src/app/pages/popover-demo/popover-demo.component.html
projects/popover/package.json
projects/popover/README.md
projects/select/package.json
projects/select/README.md
projects/svg-icon/package.json
projects/svg-icon/README.md
projects/toggle/package.json
projects/toggle/README.md
README.md
```

## Review and push from WSL2

```bash
cd /mnt/c/AR_Files/code/libraries/angular-lib-demo
git switch upgrade/angular-17
git status --short --branch
git diff --name-status e4a1ce39e6bf6c102725276befdf544baa18890c..HEAD
git log -1 --format='%H %s'
git push origin upgrade/angular-17
```

Wait for the Angular Library Demo Web workflow to build, run Chrome tests, and verify Pages output. The deployment job remains scoped to `main-github`. Merging or deploying awaits separate approval.

## Manual publication

All nine `17.0.0` versions were available in the registry at preflight. For all nine packages, `latest` and `angular-16` pointed to `16.0.0`. Recheck availability and record historical tags before publishing. Publication, tag promotion, registry consumer verification and deployment are pending.

```bash
packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
for pkg in "${packages[@]}"; do
  npm publish "./dist/ng-ar-$pkg-17.0.0.tgz" --access public --tag angular-17 || break
done
```

If a publish command was accepted but the metadata is temporarily missing, retry the verification with `--prefer-online` and check the registry directly if needed. Check each package individually before deciding where to resume.

```bash
for pkg in "${packages[@]}"; do
  echo "========== @ng-ar/$pkg =========="
  npm view "@ng-ar/$pkg@17.0.0" version peerDependencies --prefer-online
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
done
```

After all nine versions are visible under `angular-17`, validate a fresh Angular 17.3 consumer against the registry. Then promote `latest` and compare the historical tags with the recorded values.

```bash
for pkg in "${packages[@]}"; do
  npm dist-tag add "@ng-ar/$pkg@17.0.0" latest || break
done
for pkg in "${packages[@]}"; do
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
done
```
