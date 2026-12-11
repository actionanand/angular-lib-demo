# Angular 19 migration

This migration starts from `6934058575adfd5f881de36dd477c7aac8db4cb7` on `upgrade/angular-19`, the same commit as the validated Angular 18 baseline. Angular 19.2 is a historical, unsupported release. The workspace remains a Zone.js-based static GitHub Pages app. [Angular compatibility matrix](https://angular.dev/reference/versions)

## Dependency and schematic migration

| Dependency | Angular 18 baseline | Angular 19 release |
| --- | --- | --- |
| Framework and compiler-cli | 18.2.14 | 19.2.25 |
| Angular CLI and DevKit | 18.2.21 | 19.2.27 |
| Angular CDK | 18.2.14 | 19.2.19 |
| ng-packagr | 18.2.1 | 19.2.2 |
| TypeScript | 5.5.4 | 5.8.3 |
| Node.js and Node types | 22.24.0 and 22.20.8 | 22.24.0 and 22.20.8 |
| Zone.js | 0.14.10 | 0.15.1 |
| RxJS and tslib | 7.8.2 and 2.9.1 | 7.8.2 and 2.9.1 |

Public npm metadata was used to select the stable 19.2 patch versions and verify their peers and engines. npm 10.9.9 initially rejected resolution against the installed Angular 18 graph. A fresh directory resolved the pinned Angular 19 manifest and generated the format 2 lockfile. The workspace passed `npm ci` without peer bypass flags. `ng version` and `npm ls` verified the installed graph.

The installed CLI ran the official Core, CLI and CDK migrations in `--migrate-only` mode from the versions in the table. The Core migration removed redundant explicit standalone flags where it detected them. Its PendingTasks and server bootstrap rules, the CLI workspace and server import rules, and the CDK v19 migration required no source changes. The workspace already uses the application builder. The optional initializer conversion had no application use to migrate. The Directives migration used the safe signal inputs, outputs, signal queries and inject schematics. [Angular 19 migration reference](https://v19.angular.dev/reference/migrations)

## Validation

- All nine production library builds and the demo completed on Node 22.24.0. The final workspace build took 38.8 seconds, with 11.5 seconds for the production app builder. Timing is from one local run and is sensitive to caches and other processes.
- All 40 ChromeHeadless tests passed. The suite counts in build order were 9, 3, 4, 2, 8, 3, 2, 2, 1 and 6. This retains the 35-test baseline and adds custom SVG loader and shared caching coverage, projected input query and focus checks for both input libraries, Select form writes and synchronous callbacks, and the demo model update.
- A disposable Angular 19.2 workspace installed the nine npm tarballs without path aliases. A standalone application built and passed all six route checks with those packages at desktop and mobile sizes. An independent Angular NgModule entry point directly imported the standalone APIs and tested the custom SVG loader, forms, overlays, programmatic opening, all four service arrow directions and module-declared dynamic component content. Its npm lock matched the archive integrity for all nine packages. The Select README-only repack kept its executable FESM identical.
- Chrome ran the six demo routes on the saved Angular 18 output and the final Angular 19 output at 1440×1000 and 390×844. Checks covered direct URLs, refresh, navigation and lazy chunks, native email validation, SVG rendering, dropdown keyboard and mouse selection and focus, interactive tractor actions, Select search and virtual rows, toggle state, autofocus, ancestor highlighting and pointer events. The runs detected no horizontal page overflow or unexpected browser failures.
- The Popover checks covered the Manual contour, shared targets and triggers, arrow-off and live themed settings, focus retention, target offsets, service text, template and component content, vertical fallback, resize, and scroll repositioning. The Manual contour passed desktop, mobile and emulated 125%, 150% and 200% zoom checks. Visual review covered Manual and themed panels and the four service arrow crops. Screenshots are outside the checkout in `C:/Users/meeta/AppData/Local/Temp/angular19-validation/`, including `screenshots/manual-after-desktop.png` and `consumer-service-*.png`.
- The production Pages output is `dist/ngx-testing-app/browser/`. The base href is `/angular-lib-demo/`, and the existing workflow's `404.html` fallback was reproduced from `index.html`. CI and live deployment await manual branch actions.
- Archive inspection verified the scoped manifest, peer ranges, declaration exports, standalone metadata, partial Ivy FESM, README and MIT license in each tarball. Angular and CDK remain external imports. The archive entries contain no removed wrapper files, demo output or dependencies.

### Bundle and virtual scrolling comparison

The baseline is the saved production output of the Angular 18 workspace after the Popover 18.1.0 changes. The table compares raw emitted bytes and the same Brotli quality setting for both saved outputs.

| Measurement | Angular 18 | Angular 19 |
| --- | ---: | ---: |
| Initial JavaScript | 381,138 B | 383,329 B |
| Initial CSS | 4,735 B | 4,859 B |
| Total initial | 385,873 B | 388,188 B |
| Initial compressed with Brotli quality 4 | 124,498 B | 126,309 B |
| Lazy JavaScript chunks | 8 | 8 |
| Lazy JavaScript total | 218,335 B | 221,695 B |
| All emitted JavaScript and CSS | 604,208 B | 609,883 B |

The final Angular CLI estimate was 109.02 kB initial transfer. The previous Angular 18 CLI estimate for the Popover follow-up build was 107.21 kB. Initial raw size grew by about 0.6%, and all budgets passed without changes. Both versions rendered 12 Select option elements for 10,000 items at both viewports. End-to-end search checks stayed in the tens of milliseconds in both versions. These samples include browser event, rendering and automation timing.

### Changed areas

Changes cover the root package and lockfile, workflow validation triggers, all nine manifests and public barrels, the removed wrappers and replacement SVG providers, library declarations and tests, the demo's standalone defaults and Popover checkbox model, and the package and workspace documentation. `git diff --name-status 6934058..HEAD` lists the exact files. See the [standalone and signal inventory](ANGULAR-19-MODERNIZATION.md) for public API changes and retained behaviors.

## Security audit

Both versions were audited on the same workstation against public npm metadata.

| Scope | Angular 18 | Angular 19 |
| --- | --- | --- |
| Full workspace | 70 findings (3 critical, 20 high, 40 moderate, 7 low) | 54 findings (3 critical, 15 high, 34 moderate, 2 low) |
| Runtime tree | 9 findings (4 high and 5 moderate) | 0 findings reported |

The remaining critical audit entries are `piscina`, `tar`, and `websocket-driver` in the development toolchain. npm also emitted deprecation notices for locked tooling, including ng-packagr. The zero-count runtime audit is specific to the checked registry snapshot. Angular and CDK remain peers, and the Angular 19 line is outside support.

## Archives

Each package is 19.0.0. The manifests restrict Angular peers to `~19.2.25` and CDK peers to `~19.2.19` where applicable. Input declares `@ng-ar/svg-icon: ^19.0.0`.

| Archive in `dist/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `ng-ar-svg-icon-19.0.0.tgz` | 14326 | `09829d19ad918c5a6d1f17e275c4104cff3a19c0d2a47d598fb6e7cb0cec945f` |
| `ng-ar-md-input-19.0.0.tgz` | 5237 | `98c1265f20b5197966920246e318c54314a212e539d609b562ce7abda1e9d87e` |
| `ng-ar-input-19.0.0.tgz` | 26841 | `62e373a50cfa7ffd4dce450585aeec05f70f6b3958eaea80100e67320983b4f1` |
| `ng-ar-bg-svg-19.0.0.tgz` | 5439 | `7380145e28f799a9b05c1985f01ce8c130157a0e81680c045f1f6696d86aa118` |
| `ng-ar-popover-19.0.0.tgz` | 40176 | `e48901ef6c763c83847378bd7dc41b01dcd598b50af16d7d4c89be03325f68c1` |
| `ng-ar-dropdown-19.0.0.tgz` | 10041 | `713b993dc054bec89916eed916f97d0d41fcf4fea19bfafad2df99feb1687c8e` |
| `ng-ar-select-19.0.0.tgz` | 10705 | `fbefbf330cbbd7d74b3cf2efcaec809b031ed5e1598892e4dbcff4aa57f427e7` |
| `ng-ar-toggle-19.0.0.tgz` | 6597 | `cb08d9d6a7f1d33455401e3c6bc2721af47bf165a52fc93d85ec2ddf780491cf` |
| `ng-ar-directives-19.0.0.tgz` | 7522 | `3923dc9d267073e9d316633a89030d9389a6bd3dabfbaa5ac071324c5752bb4b` |

## Git review and CI

The validated implementation is commit `6cd05bfa1a5b5be1306f2d4415b05acc906661fa`. The validation documents are in the follow-up commit. `git rev-parse HEAD` reports the final documentation head.

From the WSL2 checkout root, review and push the Angular 19 branch. The workflow validates this branch and deploys Pages only from `main-github`. Review the resulting CI run before publishing packages.

```bash
git switch upgrade/angular-19
git status --short --branch
git log --oneline 6934058..HEAD
git diff --stat 6934058..HEAD
git push -u origin upgrade/angular-19
```

## Manual npm publication

The pre-release public registry check found no 19.0.0 version for any package. At that check, `angular-18` was 18.1.0 for Popover and 18.0.0 for the other eight packages. Recheck via npm immediately before publishing. SVG Icon precedes Input in the publication order.

```bash
packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
for pkg in "${packages[@]}"; do
  npm view "@ng-ar/$pkg" versions dist-tags --json --prefer-online
done

for pkg in "${packages[@]}"; do
  npm publish "./dist/ng-ar-$pkg-19.0.0.tgz" \
    --access public --tag angular-19 || break
done
```

After publication, use this read-only check. It retries each unresolved package independently and returns nonzero if any version or tag still cannot be confirmed. Registry propagation may temporarily produce E404. Wait and repeat verification if a publication command already succeeded.

```bash
verify_angular_19() {
  local -a pending=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
  local -a retry=()
  local attempt pkg version tag

  for ((attempt=1; attempt<=12; attempt++)); do
    retry=()
    for pkg in "${pending[@]}"; do
      version=$(npm view "@ng-ar/$pkg@19.0.0" version --prefer-online --fetch-retries=0 --fetch-timeout=15000 2>/dev/null) || version=
      tag=$(npm view "@ng-ar/$pkg@angular-19" version --prefer-online --fetch-retries=0 --fetch-timeout=15000 2>/dev/null) || tag=
      if [[ $version == 19.0.0 && $tag == 19.0.0 ]]; then
        printf 'Verified @ng-ar/%s 19.0.0 (angular-19)\n' "$pkg"
      else
        retry+=("$pkg")
      fi
    done
    if (( ${#retry[@]} == 0 )); then return 0; fi
    pending=("${retry[@]}")
    if (( attempt < 12 )); then sleep 15; fi
  done
  printf 'Unresolved packages after 12 attempts: %s\n' "${pending[*]}" >&2
  return 1
}
verify_angular_19
```

Once all nine versions and tags are verified, promote the releases to `latest` and confirm the historical tags. Main integration and the Pages deployment remain separate approval steps.

```bash
for pkg in "${packages[@]}"; do
  npm dist-tag add "@ng-ar/$pkg@19.0.0" latest || break
done

for pkg in "${packages[@]}"; do
  echo "========== @ng-ar/$pkg =========="
  npm view "@ng-ar/$pkg@19.0.0" version peerDependencies --prefer-online
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
  echo
done
```
