# Angular 18 migration

The migration started at `ca94abd927ca86ecdf665f890d8d7884fdd866f6` on `upgrade/angular-18`. The previous Angular 17 migration is `1132d32f98a7e1ef9980a4d881eaa78550e0c862`. Use `git log --oneline ca94abd..HEAD` from the completed branch to list the migration commits. [Architecture and modernization](ANGULAR-18-MODERNIZATION.md)

Angular 18.2 is an unsupported historical release. Its historical Node range was `^18.19.1 || ^20.11.1 || ^22.0.0`, TypeScript range `>=5.4 <5.6`, and RxJS range `^6.5.3 || ^7.4.0`. Local development and CI use the same Node 22 pin in `.nvmrc`. [Angular compatibility matrix](https://angular.dev/reference/versions)

| Dependency | Angular 17 | Angular 18 |
| --- | --- | --- |
| Angular framework and compiler-cli | 17.3.12 | 18.2.14 |
| Angular CLI and DevKit | 17.3.17 | 18.2.21 |
| Angular CDK | 17.3.10 | 18.2.14 |
| ng-packagr | 17.3.0 | 18.2.1 |
| TypeScript | 5.4.5 | 5.5.4 |
| Node.js | 18.20.8 | 22.24.0 |
| Node type definitions | 16.18.126 | 22.20.8 |
| RxJS, Zone.js, tslib | 7.8.2, 0.14.10, 2.9.1 | 7.8.2, 0.14.10, 2.9.1 |
| angular-cli-ghpages | 1.0.7 | Removed |

The legacy Pages helper only backed the old `ng deploy` target. The active GitHub Actions workflow uses the Pages artifact and deployment actions with the repository token. The migration removes the old helper and its target. Deployments continue from `main-github` through the workflow.

## Migrations and validation

The clean install passed on Node.js 22.24.0 and npm 10.9.9 without peer bypasses. npm's metadata-only lock initially disagreed with the clean install about watcher placement. A normal install in a disposable directory produced a lockfile that passed `npm ci` and retained format 2. The installed graph has one version of each Angular framework package and supports the pinned Node runtime.

The official CLI, Core and CDK `--migrate-only` updates ran from their Angular 17 versions. Core migrated HTTP module providers. The official standalone conversion and app bootstrap phases ran without pruning library NgModules. The official control-flow migration converted eligible templates. Its duplicate template-reference notice concerned two separate Dropdown projection contexts which use the same named contract. The official application-builder migration used `ng update @angular/cli --migrate-only --name use-application-builder`. Strict compiler and template settings stayed enabled.

All ten production builds passed. All 32 ChromeHeadless tests passed. Per-project counts in build order were svg-icon 8, md-input 2, input 3, bg-svg 2, Popover 5, Dropdown 3, Select 1, Toggle 2, Directives 1, demo 5. Popover retained its rendered-arrow tests and verified standalone injected content and close results. Dropdown retained its focus-transfer regression and verified duplicate row identity after reordering. Toggle verified public writes, event timing, disabled state and reactive form reset.

All six Pages routes passed direct navigation, refresh, and interaction checks at 1440 × 1000 and 390 × 844. Deep routes rendered from a Pages-style HTTP 404 fallback. Chrome requested the Select chunk on navigation, and the browser checks found no unexpected console errors, failed requests or horizontal overflow. Twelve screenshots are in the local `C:/Users/meeta/.codex/visualizations/2026/12/10/01a25ef7-4cbb-7481-8c7c-6b80ca2342bd/angular18-demo` directory. Windows Chrome supplied local browser coverage. GitHub Actions and the live site remain pending the manual push and deployment approval.

The separate standalone and NgModule consumer applications built against the nine local tarballs without workspace aliases. The npm lockfile matched the SHA-512 integrity of each archive. The standalone consumer passed the same six route checks on both viewports, including its configured HTTP and animation providers and lazy pages. The NgModule consumer compiled the previous public wrappers and verified SVG registry rendering, both Popover overlay paths and its reactive form toggle in Chrome.

## Security audit

The workspace audit moved from 72 findings in Angular 17 to 70 in Angular 18 (3 critical, 20 high, 40 moderate, 7 low). The three critical findings remain in development dependencies involving Piscina, tar and websocket-driver. The production count remained 9 (4 high and 5 moderate), affecting Angular common, compiler, core, router, animations, CDK, forms and the browser packages. Angular and CDK remain peers in published libraries. The app should use the existing Pages workflow and keep its development server on a trusted interface. Long-term remediation requires an Angular release that receives security fixes.

## Release artifacts

All nine archives passed manifest, FESM2022, standalone metadata, partial Ivy, public export, declaration, README and license checks. The published packages declare framework peers and contain no bundled Angular or CDK, development files or credential markers.

| Archive in `dist/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `ng-ar-svg-icon-18.0.0.tgz` | 28467 | `4c59db4d34b02322c24566ba5babb4aca8d62541b46367e9cec57369efa2e663` |
| `ng-ar-md-input-18.0.0.tgz` | 9385 | `8edede9f5e6f72a83c8b1bcd99aff9b3f12922a7fd7a87bbb848fc8d132a56da` |
| `ng-ar-input-18.0.0.tgz` | 61060 | `f49fbd3a88238f7280a8c43f4399472e6b683d388e0f5deb3648af00f7338819` |
| `ng-ar-bg-svg-18.0.0.tgz` | 9665 | `0763a118d8fda185674ecbddedf89fc8714b2a77ec07de0a1d64def704953bce` |
| `ng-ar-popover-18.0.0.tgz` | 73938 | `755e09c6a9a0eea55bb84a104e50397f5902e156a7d2888056cbbb760a7d5888` |
| `ng-ar-dropdown-18.0.0.tgz` | 21137 | `752297409157065ccca6883880f69089862317b3dd4f8827a6cc152e6ab82e5e` |
| `ng-ar-select-18.0.0.tgz` | 20067 | `a9047973af0270704a77b432ca91fcdc7513e86d9c7147232abcdd11f4118c5b` |
| `ng-ar-toggle-18.0.0.tgz` | 12162 | `3626f79075f236f734ad63bdcca98cced401ea5c52ff80b8ca5ccae23f3dabb3` |
| `ng-ar-directives-18.0.0.tgz` | 13742 | `c3ace77954aa3e095683e242aa0b91cef33a6a03564b779e868a01f884413cde` |

Each library also installed and compiled in its own disposable Angular consumer. Only Input needed a companion package under the scope, svg-icon.

## Changed files

```text
.github/workflows/angular-lib-web.yml
.nvmrc
angular.json
CHANGELOG.md
documentation/ANGULAR-18-MIGRATION.md
documentation/ANGULAR-18-MODERNIZATION.md
documentation/ANGULAR-UPGRADE-HISTORY.md
package-lock.json
package.json
projects/bg-svg/package.json
projects/bg-svg/README.md
projects/bg-svg/src/lib/bg-svg.module.ts
projects/bg-svg/src/lib/bg-svg/bg-svg.component.spec.ts
projects/bg-svg/src/lib/bg-svg/bg-svg.component.ts
projects/directives/package.json
projects/directives/README.md
projects/directives/src/lib/directives.module.ts
projects/directives/src/lib/directives.spec.ts
projects/directives/src/lib/directives.ts
projects/directives/src/lib/pointer.component.ts
projects/dropdown/package.json
projects/dropdown/README.md
projects/dropdown/src/lib/dropdown.component.html
projects/dropdown/src/lib/dropdown.component.ts
projects/dropdown/src/lib/dropdown.module.ts
projects/dropdown/src/lib/dropdown.spec.ts
projects/input/package.json
projects/input/README.md
projects/input/src/lib/directives/input-ref.directive.ts
projects/input/src/lib/input.module.ts
projects/input/src/lib/input/input.component.html
projects/input/src/lib/input/input.component.spec.ts
projects/input/src/lib/input/input.component.ts
projects/md-input/package.json
projects/md-input/README.md
projects/md-input/src/lib/directives/input-ref.directive.ts
projects/md-input/src/lib/md-input.module.ts
projects/md-input/src/lib/md-input/md-input.component.spec.ts
projects/md-input/src/lib/md-input/md-input.component.ts
projects/ngx-testing-app/src/app/app-routing.module.ts
projects/ngx-testing-app/src/app/app.component.spec.ts
projects/ngx-testing-app/src/app/app.component.ts
projects/ngx-testing-app/src/app/app.config.ts
projects/ngx-testing-app/src/app/app.module.ts
projects/ngx-testing-app/src/app/app.routes.ts
projects/ngx-testing-app/src/app/pages/home/home.component.html
projects/ngx-testing-app/src/app/pages/home/home.component.spec.ts
projects/ngx-testing-app/src/app/pages/home/home.component.ts
projects/ngx-testing-app/src/app/pages/home/home.routes.ts
projects/ngx-testing-app/src/app/pages/library-demos/directives-demo.component.ts
projects/ngx-testing-app/src/app/pages/library-demos/directives-demo.html
projects/ngx-testing-app/src/app/pages/library-demos/dropdown-demo.component.ts
projects/ngx-testing-app/src/app/pages/library-demos/dropdown-demo.html
projects/ngx-testing-app/src/app/pages/library-demos/library-demos.ts
projects/ngx-testing-app/src/app/pages/library-demos/select-demo.component.ts
projects/ngx-testing-app/src/app/pages/library-demos/select-demo.html
projects/ngx-testing-app/src/app/pages/library-demos/toggle-demo.component.ts
projects/ngx-testing-app/src/app/pages/library-demos/toggle-demo.html
projects/ngx-testing-app/src/app/pages/popover-demo/popover-demo.component.html
projects/ngx-testing-app/src/app/pages/popover-demo/popover-demo.component.ts
projects/ngx-testing-app/src/main.ts
projects/popover/package.json
projects/popover/README.md
projects/popover/src/lib/popover-module.ts
projects/popover/src/lib/popover-service.spec.ts
projects/popover/src/lib/popover-service.ts
projects/popover/src/lib/popover-target.ts
projects/popover/src/lib/popover-trigger.ts
projects/popover/src/lib/popover.html
projects/popover/src/lib/popover.spec.ts
projects/popover/src/lib/popover.ts
projects/select/package.json
projects/select/README.md
projects/select/src/lib/select.component.html
projects/select/src/lib/select.component.ts
projects/select/src/lib/select.module.ts
projects/svg-icon/package.json
projects/svg-icon/README.md
projects/svg-icon/src/lib/services/svg-loader/svg-loader.spec.ts
projects/svg-icon/src/lib/svg-icon.module.ts
projects/svg-icon/src/lib/svg-icon/svg-icon.component.spec.ts
projects/svg-icon/src/lib/svg-icon/svg-icon.component.ts
projects/toggle/package.json
projects/toggle/README.md
projects/toggle/src/lib/toggle.module.ts
projects/toggle/src/lib/toggle.spec.ts
projects/toggle/src/lib/toggle.ts
README.md
tsconfig.json
```

## Review and push from WSL2

```bash
cd /mnt/c/AR_Files/code/libraries/angular-lib-demo
git switch upgrade/angular-18
git status --short --branch
git log --oneline ca94abd..HEAD
git diff --name-status ca94abd..HEAD
git push origin upgrade/angular-18
```

Wait for the Angular Library Demo Web workflow to pass on the upgrade branch. Publication, tag promotion and public deployment are manual. Merge to `main` and fast-forward `main-github` only after approval.

## Publish and verify the npm release

Public registry metadata at preflight showed all nine `18.0.0` versions available and `latest` and `angular-17` at `17.0.0` for every package. Recheck exact versions and record the current tags before publishing. Use the archives in the verified build's `dist/`.

```bash
packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
for pkg in "${packages[@]}"; do
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
done
for pkg in "${packages[@]}"; do
  npm publish "./dist/ng-ar-$pkg-18.0.0.tgz" --access public --tag angular-18 || break
done
```

An accepted upload can take time to appear on npm. This read-only check retries every unresolved package independently for up to 12 attempts, with 15 seconds between rounds.

```bash
verify_angular18() {
  local attempt pkg version tags
  local -a pending=("${packages[@]}") remaining
  for ((attempt=1; attempt<=12; attempt++)); do
    remaining=()
    for pkg in "${pending[@]}"; do
      version=$(npm view "@ng-ar/$pkg@18.0.0" version --prefer-online 2>/dev/null)
      tags=$(npm dist-tag ls "@ng-ar/$pkg" --prefer-online 2>/dev/null)
      if [[ "$version" == 18.0.0 ]] && grep -Fxq 'angular-18: 18.0.0' <<< "$tags"; then
        printf 'Verified @ng-ar/%s@18.0.0\n' "$pkg"
      else
        remaining+=("$pkg")
      fi
    done
    (( ${#remaining[@]} == 0 )) && return 0
    pending=("${remaining[@]}")
    (( attempt < 12 )) && sleep 15
  done
  printf 'Unresolved: %s\n' "${pending[*]}" >&2
  return 1
}
verify_angular18
```

After all nine versions are verified and a fresh registry consumer builds, promote `latest`.

```bash
for pkg in "${packages[@]}"; do
  npm dist-tag add "@ng-ar/$pkg@18.0.0" latest || break
done
```

Verify both new tags and review the historical tags against the preflight values.

```bash
verify_final_tags() {
  local pkg tags failed=0
  for pkg in "${packages[@]}"; do
    printf '\n@ng-ar/%s\n' "$pkg"
    if tags=$(npm dist-tag ls "@ng-ar/$pkg" --prefer-online); then
      printf '%s\n' "$tags"
      grep -Fxq 'angular-18: 18.0.0' <<< "$tags" &&
        grep -Fxq 'latest: 18.0.0' <<< "$tags" || failed=1
    else
      failed=1
    fi
  done
  return "$failed"
}
verify_final_tags
```
