# Angular 16 migration

The migration starts at `d6c804986a6c4f8550097eb31258b37625ce5171` on `upgrade/angular-16`. That commit was also the remote tip of `upgrade/angular-15` at the start of this work. Angular 16 is an unsupported historical milestone. [Angular version compatibility](https://angular.dev/reference/versions)

## Dependencies

| Dependency | Angular 15 baseline | Angular 16 |
| --- | --- | --- |
| Angular framework and compiler-cli | 15.2.10 | 16.2.12 |
| Angular CLI and DevKit build-angular | 15.2.11 | 16.2.16 |
| Angular CDK | 15.2.2 | 16.2.14 |
| ng-packagr | 15.2.2 | 16.2.3 |
| TypeScript | 4.9.5 | 5.1.6 |
| Node.js in `.nvmrc` | 18.20.8 | 18.20.8 |
| RxJS, Zone.js, tslib | 7.8.2, 0.13.3, 2.9.1 | 7.8.2, 0.13.3, 2.9.1 |
| Jasmine, Karma | 4.6.1, 6.4.4 | 4.6.1, 6.4.4 |
| Karma Chrome launcher, coverage | 3.2.0, 2.2.1 | 3.2.0, 2.2.1 |
| Karma Jasmine adapter, HTML reporter | 5.1.0, 2.3.0 | 5.1.0, 2.3.0 |
| Jasmine types, Node types | 4.6.6, 16.18.126 | 4.6.6, 16.18.126 |
| angular-cli-ghpages | 1.0.7 | 1.0.7 |

Angular 16.2 accepted Node.js `^16.14.0 || ^18.10.0`, TypeScript `>=4.9.3 <5.2.0`, and RxJS `^6.5.3 || ^7.4.0`. This workspace keeps its Node.js `^18.10.0` engine because its locked Browserslist data also requires Node.js 18. Node.js 18 is out of support.

Updating the existing lockfile in place hit npm's peer resolution conflict with the Angular 15 builder. npm resolved the updated manifest in an empty temporary directory while keeping lockfile format 2. The workspace then passed a clean `npm ci` on Node.js 18.20.8 and npm 10.8.2 with normal peer resolution. The lockfile contains one copy of each Angular framework package, all at 16.2.12.

## Source and packaging

The official CLI, core, and CDK 16 schematics ran with `ng update --migrate-only` after installing the target versions. Their checks required no source edits. The workspace already used partial Ivy and had no `entryComponents` or `moduleId` declarations. Angular 16 removes ngcc and View Engine compatibility, so consumers must use Ivy-compatible dependencies. [Angular CLI update reference](https://angular.dev/cli/update) · [Angular 16 release notes](https://github.com/angular/angular/releases/tag/16.0.0)

The migration updates the root manifests and lockfile, nine library manifests and READMEs, root README, changelog and upgrade history. Five demo templates update their documentation links to the Angular 16 branch. NgModules, public entry points, strict settings, routes, forms, Popover behavior and the regression assertions are carried forward. Input peers on svg-icon `^16.0.0`. Popover and Select independently peer on CDK `~16.2.14`. All Angular framework peers use `~16.2.12`. The npm scripts, Node pin and GitHub Pages workflow continue to use the existing build order and deployment branch. The demo base href is `/angular-lib-demo/`.

Browser verification found that mouse focus could leave the dropdown host before a non-focusable option received its click. Options now use `tabindex="-1"` to support click focus without another Tab stop. A regression test covers focus transfer, selection through the existing ControlValueAccessor, and focus restoration. The input demo's fixed-width rows and background example now wrap at narrow widths. These styles are scoped to the demo.

## Local validation

| Project | Production build | ChromeHeadless tests | Release version |
| --- | --- | ---: | --- |
| svg-icon | Passed | 7 | 16.0.0 |
| md-input | Passed | 2 | 16.0.0 |
| input | Passed | 3 | 16.0.0 |
| bg-svg | Passed | 1 | 16.0.0 |
| popover | Passed | 4 | 16.0.0 |
| dropdown | Passed | 2 | 16.0.0 |
| select | Passed | 1 | 16.0.0 |
| toggle | Passed | 1 | 16.0.0 |
| directives | Passed | 1 | 16.0.0 |
| ngx-testing-app | Passed | 4 | Private demo |

All 26 specs passed with the installed Windows Chrome. The Popover suite includes the original arrow regression, which checks the actual rendered border at the resolved position, the white fallback, CSS variable themes, bound updates on an open overlay, and panel and trigger overrides on reopen. The separate service spec verifies the close result. WSL2 Chrome and the GitHub-hosted CI run were outside the local execution environment.

A temporary Angular 16.2.12 application installed the exact nine tarballs together, verified their lockfile integrity, and built the demo through their public NgModules without workspace path aliases. Three additional manifests resolved Popover, Dropdown and Select individually against Angular 16 peers. Each resolved only its own package under `@ng-ar`.

All six demo routes passed direct navigation and refresh checks with a local SPA fallback at 1440 × 1000 and 390 × 844. Browser checks covered input validation and SVG rendering, Popover arrow direction and theme, Dropdown selection, tractor actions, outside dismissal and disabling, Select search and virtual scrolling, item #42, keyboard and custom toggles, autofocus, ancestor highlighting, and pointer tracking. Chrome reported no console errors, failed HTTP responses, or horizontal page overflow in the final run. Twelve screenshots were captured outside the repository.

The first Windows build stopped in an ng-packagr stylesheet worker with exit code `0xC0000005`. The local retry used `NG_BUILD_MAX_WORKERS=2`. The final demo's initial bundle was 572.44 kB, above the existing 500 kB warning budget. The demo test emits a navigation-outside-Angular-zone warning and still passes.

## Security audit

The full lockfile audit reported 71 findings (5 critical, 18 high, 41 moderate, 7 low). The critical findings were associated with the development toolchain, including the legacy Pages helper, gh-pages, Piscina, tar and websocket-driver. The production audit reported 9 findings (4 high and 5 moderate) in Angular framework and CDK packages. The branch retains the requested historical versions. Use the GitHub Actions pipeline for Pages and keep the local development server on a trusted interface. Plan security upgrades on the later supported Angular release line.

## Verified archives

All nine archives contain Angular Package Format FESM2022 bundles, partial Ivy declarations, public TypeScript declarations, package exports, READMEs and MIT licenses. The Popover archive includes its original license and attribution. Generated source maps include source from the public repository. The archive entries exclude node_modules, demo files and standalone TypeScript implementation files.

| Path | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/ng-ar-svg-icon-16.0.0.tgz` | 27823 | `a40b2f77ffca7e91efd33745281f323df69ce04e0a32678b13cba018aa9433d4` |
| `dist/ng-ar-md-input-16.0.0.tgz` | 8789 | `456c1f0af51792a0af59ec0a92d313c4be78540d8d8af23dcb82a4fa43b2ce32` |
| `dist/ng-ar-input-16.0.0.tgz` | 60737 | `ef64f261a6ac815e084d186677b1726abcd3f31532d0926b51bdef9294306f02` |
| `dist/ng-ar-bg-svg-16.0.0.tgz` | 8337 | `bd0ccbd0c1f0780e2b519db90ea427eb17b0222bafc8671f6d759ea2d8b45cda` |
| `dist/ng-ar-popover-16.0.0.tgz` | 73782 | `12c2fb09688b4fa5a4e00802804283c63e1c67f6c0316d419a1facdeb09f8cc9` |
| `dist/ng-ar-dropdown-16.0.0.tgz` | 17813 | `27a8685f14234f33ee860230a6caf323a49091de48a9f8cd30acd0ec526ef29f` |
| `dist/ng-ar-select-16.0.0.tgz` | 18488 | `88cd1f4c66b626a89732936f7eaf7da7102e9f4c0f0355e424e242760b6c7947` |
| `dist/ng-ar-toggle-16.0.0.tgz` | 11750 | `dbaacebd925b76b85d983040e342b7379f06c0ef8d63e0d3560db1c89281e20a` |
| `dist/ng-ar-directives-16.0.0.tgz` | 13086 | `894fd9b404681ca93333781e7e4d24dc5dbd68fa4802aeb3ec9e71eb61cfc179` |

## Changed files

The validated change consists of the following files.

```text
CHANGELOG.md
documentation/ANGULAR-16-MIGRATION.md
documentation/ANGULAR-UPGRADE-HISTORY.md
package-lock.json
package.json
projects/bg-svg/package.json
projects/bg-svg/README.md
projects/directives/package.json
projects/directives/README.md
projects/dropdown/package.json
projects/dropdown/README.md
projects/dropdown/src/lib/dropdown.component.html
projects/dropdown/src/lib/dropdown.spec.ts
projects/input/package.json
projects/input/README.md
projects/md-input/package.json
projects/md-input/README.md
projects/ngx-testing-app/src/app/pages/home/home.component.scss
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
git switch upgrade/angular-16
git status --short --branch
git diff --name-status d6c804986a6c4f8550097eb31258b37625ce5171..HEAD
git log -1 --format='%H %s'
git push origin upgrade/angular-16
```

Wait for the Angular Library Demo Web build on `upgrade/angular-16`. The workflow builds, tests and checks Pages output on this branch. Deployment is scoped to `main-github`.

## Manual npm release

The registry check found all nine `16.0.0` versions available. Publication and promotion are pending. Before publishing, recheck exact versions and record each package's existing tags. The Angular 15 baseline had `latest` and `angular-15` at 15.0.2 for svg-icon, md-input, input and bg-svg, 15.1.3 for Popover, and 15.0.1 for the remaining packages. The first four packages also had `angular-14` at 14.0.0.

Run the commands after CI passes. Stop on the first failure and check which versions the registry accepted before resuming.

```bash
npm publish ./dist/ng-ar-svg-icon-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-md-input-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-input-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-bg-svg-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-popover-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-dropdown-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-select-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-toggle-16.0.0.tgz --access public --tag angular-16 &&
npm publish ./dist/ng-ar-directives-16.0.0.tgz --access public --tag angular-16
```

Verify the exact version, peer dependencies, and tags on all nine packages.

```bash
packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
for pkg in "${packages[@]}"; do
  npm view "@ng-ar/$pkg@16.0.0" version peerDependencies || break
  npm dist-tag ls "@ng-ar/$pkg" || break
done
```

Once all nine `angular-16` tags point to 16.0.0, validate a fresh Angular 16 consumer against the registry. Then promote `latest` and verify that the earlier version-specific tags still match their recorded values.

```bash
for pkg in "${packages[@]}"; do
  npm dist-tag add "@ng-ar/$pkg@16.0.0" latest || break
done
for pkg in "${packages[@]}"; do
  npm dist-tag ls "@ng-ar/$pkg" || break
done
```
