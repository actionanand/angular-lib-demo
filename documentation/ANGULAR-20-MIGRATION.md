# Angular 20 migration

The baseline is `5481029bd3f6c51d5794eb4d53cac08ee1e497fb` on `upgrade/angular-20`. Angular 20.3 is an unsupported historical release. The demo remains a static GitHub Pages application. [Angular compatibility matrix](https://angular.dev/reference/versions)

| Dependency | Angular 19 baseline | Angular 20 workspace |
| --- | --- | --- |
| Framework and compiler-cli | 19.2.25 | 20.3.36 |
| CLI and DevKit | 19.2.27 | 20.3.43 |
| CDK | 19.2.19 | 20.2.14 |
| ng-packagr | 19.2.2 | 20.3.2 |
| TypeScript | 5.8.3 | 5.9.3 |
| Node.js and node types | 22.24.0 and 22.20.8 | 22.24.0 and 22.20.8 |
| RxJS and tslib | 7.8.2 and 2.9.1 | 7.8.2 and 2.9.1 |
| Zone.js | Production 0.15.1 | Test-only 0.15.1 |
| Angular animations | 19.2.25 | Removed |

The workspace installed from a clean lockfile with npm 10.9.9 and no peer bypasses. The lockfile was generated from a separate working directory and checked for local workspace links. Angular peers are limited to `~20.3.36` and CDK peers to `~20.2.14` where used. Input depends on `@ng-ar/svg-icon: ^20.0.0`.

The Angular Core, CLI and CDK `--migrate-only` updates ran with the installed Angular 20 CLI. Core moved `DOCUMENT` to `@angular/core`; the other applicable Core rules needed no edits. CLI set `moduleResolution` to `bundler` and recorded the workspace’s existing naming conventions. The CDK migration finished without source edits. The existing configuration already uses the application builder. Angular test bootstraps now use `BrowserTestingModule` and `platformBrowserTesting`.

## Architecture and consumer updates

The demo uses `provideZonelessChangeDetection()` and ships without the Zone.js polyfill. The legacy library tests can still use Zone.js for `fakeAsync`, while new zoneless tests await fixture stability and exercise scheduled UI changes. Angular 20 Zone.js consumers can keep `provideZoneChangeDetection()` and their usual polyfill. [Angular 20 zoneless guide](https://v20.angular.dev/guide/zoneless)

Popover uses `animate.enter` and `animate.leave` with CSS keyframes. The panel keeps `arPopoverDisableAnimation` and respects the system's reduced-motion setting. The legacy `transformPopover` export and unused `_onAnimationStateChange` field were removed. Applications can drop legacy animation providers when their other components do not need them. Keep the shared CDK overlay stylesheet. [Angular 20 CSS animation migration guide](https://v20.angular.dev/guide/animations/migration)

The Popover trigger marks the portal for change detection when CDK resolves placement. Its former `NgZone.run()` call is gone. The existing `ArPopover.zone` member remains for compatibility. The internal SVG arrow uses signal inputs. Dropdown and Select keep their writable `disabled` API and use a signal to notify the view when Angular Forms calls `setDisabledState`. Existing selectors, forms callbacks, overlay controls and arrow styling variables carry forward.

## Validation

- All nine libraries and the demo built successfully. All 43 ChromeHeadless tests passed across the nine library suites and the final zoneless demo run. Counts in build order were 9, 3, 4, 2, 9, 4, 3, 2, 1 and 6. The new tests cover imperative Popover rendering and programmatic forms disabled state without manually forcing change detection.
- An independent Angular 20.3 workspace installed all nine tarballs without workspace aliases. Its lock integrity entries matched every release archive. Its zoneless and Zone.js builds each passed all six route checks in Chrome at 1440×1000 and 390×844. The browser verified Zone.js was loaded only in the Zone.js variant.
- The workspace demo also passed direct route loading, refresh, routing, native input validation, SVG rendering, dropdown mouse and keyboard selection, focus restoration, Select search and virtualization, toggle and directives checks. Select rendered 12 option rows for the 10,000-item list.
- Chrome observed the native Popover entry and exit events and verified reduced-motion mode suppresses both. Desktop, mobile and emulated 125%, 150% and 200% zoom checks preserved the Manual panel contour. The browser exercised live and hidden arrows, theming, focus, shared triggers and targets, fallback, resize, repositioning, and service content. Existing unit coverage verified all four service arrow placements. Screenshots are in `C:/Users/meeta/AppData/Local/Temp/angular20-validation/screenshots/`.
- The production Pages base href remains `/angular-lib-demo/`, and the SPA fallback was reproduced from the generated `index.html`. The initial bundle decreased from 388.19 kB to 306.02 kB, about 21%. The CLI estimated transfer decreased from 109.02 kB to 85.19 kB. The existing budgets passed.
- The npm registry audit reported zero runtime findings. The full workspace reported 27 findings compared with 54 in the Angular 19 baseline. The remaining findings include one critical development-path entry involving `websocket-driver`, three high and 23 moderate entries.
- Archive inspection checked the manifests, strict peer ranges, standalone partial Ivy metadata, entry point declarations, README and MIT license. The packages have no legacy animation dependency or Zone.js import.

The implementation commit is `8ecea90ac03a9283884e37ea00ed8b56d9645594`. Run `git diff --name-status 5481029..HEAD` for the exact change list. CI, publication and deployment await manual branch actions.

## Archives

| Archive in `dist/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `ng-ar-svg-icon-20.0.0.tgz` | 14023 | `bc5aa8b4de52ffd93186da3bb565c89104a4ad50a738be7ebae61558dd949cb1` |
| `ng-ar-md-input-20.0.0.tgz` | 5212 | `81a89aaf9d345705ce9901debc8b5fe0da7f45edb5e328a44638a3067b2c5695` |
| `ng-ar-input-20.0.0.tgz` | 26518 | `7b562e5c925dd3d62d8956dfecb5eb37f4cc283458f07223216a4adb92a3284d` |
| `ng-ar-bg-svg-20.0.0.tgz` | 5385 | `ed11fd379ec7a53a395a8d07706e20551a4914fe99919a920e1dac592bb6db65` |
| `ng-ar-popover-20.0.0.tgz` | 38659 | `956857ed7822ee98ed0ab928ff323648aaf20176a6ddcd436d6e416705daafdb` |
| `ng-ar-dropdown-20.0.0.tgz` | 9976 | `08030dab7a20b7790ad867a6b301ff4ea28e6bd621be64d618b6ecbb83f9d692` |
| `ng-ar-select-20.0.0.tgz` | 10663 | `b5741a79ea93b9e63e7f38cd4dfdf7efb9016ae6ddfca6db93441b173ababb70` |
| `ng-ar-toggle-20.0.0.tgz` | 6491 | `d6689cd7e78fb708284e54fb7d200cd76af9604b5c14493978831d9f7347c19b` |
| `ng-ar-directives-20.0.0.tgz` | 7642 | `c5afc511d3514625fdeb27e322594d19d6fab05d28529a6551668ed1ddda47c6` |

## Manual Git and npm release

Review and push this branch before publication. The workflow validates the migration branch and deploys only from `main-github`.

```bash
git switch upgrade/angular-20
git status --short --branch
git log --oneline 5481029..HEAD
git push -u origin upgrade/angular-20
```

Publish SVG Icon before Input. Check the registry for an existing version before publishing.

```bash
packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
for pkg in "${packages[@]}"; do
  npm view "@ng-ar/$pkg" versions dist-tags --json --prefer-online
done
for pkg in "${packages[@]}"; do
  npm publish "./dist/ng-ar-$pkg-20.0.0.tgz" --access public --tag angular-20 || break
done
```

After npm accepts publication, confirm every version and `angular-20` tag. A temporary registry E404 may reflect propagation. Only promote `latest` after all nine checks pass.

```bash
verify_angular_20() {
  local -a pending=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
  local -a retry=()
  local attempt pkg version tag
  for ((attempt=1; attempt<=12; attempt++)); do
    retry=()
    for pkg in "${pending[@]}"; do
      version=$(npm view "@ng-ar/$pkg@20.0.0" version --prefer-online --fetch-retries=0 --fetch-timeout=15000 2>/dev/null) || version=
      tag=$(npm view "@ng-ar/$pkg@angular-20" version --prefer-online --fetch-retries=0 --fetch-timeout=15000 2>/dev/null) || tag=
      if [[ $version == 20.0.0 && $tag == 20.0.0 ]]; then
        printf 'Verified @ng-ar/%s 20.0.0\n' "$pkg"
      else
        retry+=("$pkg")
      fi
    done
    if (( ${#retry[@]} == 0 )); then return 0; fi
    pending=("${retry[@]}")
    if (( attempt < 12 )); then sleep 15; fi
  done
  printf 'Unresolved packages: %s\n' "${pending[*]}" >&2
  return 1
}
if verify_angular_20; then
  for pkg in "${packages[@]}"; do
    npm dist-tag add "@ng-ar/$pkg@20.0.0" latest || break
  done
fi
for pkg in "${packages[@]}"; do
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
done
```
