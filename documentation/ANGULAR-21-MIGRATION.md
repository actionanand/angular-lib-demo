# Angular 21 migration

The migration starts at `26d1829c2b39fb21fced596e416bb1a2dd6bf0e4` on `upgrade/angular-21`. The Angular 20 implementation baseline is `8ecea90ac03a9283884e37ea00ed8b56d9645594`.

| Dependency | Angular 20 baseline | Angular 21 release |
| --- | --- | --- |
| Framework and compiler-cli | 20.3.36 | 21.2.27 |
| CLI and application build tooling | 20.3.43 | 21.2.33 |
| CDK | 20.2.14 | 21.2.14 |
| ng-packagr | 20.3.2 | 21.2.7 |
| TypeScript, Node.js, RxJS, tslib | 5.9.3, 22.24.0, 7.8.2, 2.9.1 | 5.9.3, 22.24.0, 7.8.2, 2.9.1 |
| Test runner | Jasmine 4.6.1 and Karma 6.4.4 | Vitest 4.1.12 and Playwright 1.66.0 |
| Workspace Zone.js | Test-only 0.15.1 | Removed |

npm metadata was used to select the Angular 21 patch versions and verify the engine and peer ranges. The clean lockfile was resolved in an isolated directory and passed `npm ci` on npm 10.9.9. All nine library manifests are 21.0.0. Angular peers are `~21.2.27`, CDK peers are `~21.2.14`, and Input requires `@ng-ar/svg-icon: ^21.0.0`.

## Framework and test migration

The official Core, CLI, and CDK migrations ran in `--migrate-only` mode from their Angular 20 versions. The CLI updated the TypeScript library target. The Core bootstrap migration tried to preserve the older Zone.js default. Its injected provider was removed to use the requested Angular 21 default. The control-flow migration flagged the Dropdown demo’s repeated `#optionTemplate` name. Each template is projected into a separate Dropdown and the component queries that name. The demo already uses built-in control flow there, so the two names were retained.

All ten test targets use `@angular/build:unit-test` with Vitest and Playwright Chromium. The conversion was reviewed manually and removed the legacy test entry points and Karma configurations. Assertions preserve expected boolean values, exact calls, projected content, computed SVG styles, overlay positioning, focus and Forms behavior. Zone-dependent timer utilities were replaced by fixture or application stability and explicit waits when the behavior depends on a timer. The demo’s Vitest aliases resolve built local package entry points when Vite encounters an external peer import. [Angular 21 CLI test documentation](https://v21.angular.dev/cli/test)

Run `npx playwright install chromium`, then run `npm run validate`. Alternatively, set `CHROME_BIN` to an installed Chrome or Chromium executable. CI installs Playwright Chromium on the runner and validates the migration branch. Pages deployment remains scoped to `main-github`.

## Consumers

Default-zoneless Angular 21 apps can bootstrap with their usual application config. Zone.js apps load their own `zone.js` polyfill and register `provideZoneChangeDetection()`. The workspace and published libraries do not depend on the polyfill. Existing selectors, forms contracts, theme variables and Popover CSS motion remain available.

## Validation

- All nine libraries and the demo built in production. `npm run test:built` passed all 43 tests in Chromium across the ten project targets, preserving the Angular 20 test count.
- The workspace demo passed all six routes at 1440×1000 and 390×844, including direct loads, refresh, navigation, native input validation, SVG rendering, dropdown selection and focus, Select search and virtualization, toggles, and directives. The Select demo rendered 12 rows for 10,000 options.
- Popover browser checks covered default, themed and hidden arrows, shared triggers and targets, live changes, focus, fallback and scroll. Native CSS entry and exit events fired and were suppressed by reduced motion. The contour was visually reviewed at desktop and mobile sizes. The browser checks also passed at emulated 125%, 150% and 200% zoom. Screenshots are under `C:/Users/meeta/AppData/Local/Temp/angular21-validation/screenshots/`.
- An independent Angular 21 application installed all nine tarballs without TypeScript workspace aliases. Its lockfile matched the integrity value of every archive. Both its default-zoneless and explicit Zone.js builds passed the six Chrome route checks at desktop and mobile sizes.
- The production initial bundle was 312.87 kB compared with 306.02 kB in the Angular 20 build. The estimated initial transfer was 86.83 kB. The existing budgets passed.
- npm audit reported zero production findings and 15 full-workspace findings, down from 27 in the Angular 20 report. There were 14 moderate findings and one high development finding involving `tar`. Vitest's Sass compile still reports deprecation notices for existing `@import` rules.
- Each tarball passed inspection for package identity, version, peer ranges, standalone partial Ivy output, types, README and license. The archives exclude test files and dependencies. Working tree changes are in implementation commit `f29e92f35dda48df152895a6ff10ea45e312fd91` and its documentation follow-up. CI, npm publication and Pages deployment await manual actions.

## Release archives

| Archive in `dist/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `ng-ar-svg-icon-21.0.0.tgz` | 13999 | `d3f353dae6cbe9b128d4ff154acb85cbdc52bbc1251a1ec3db4a617439d9d1d9` |
| `ng-ar-md-input-21.0.0.tgz` | 5196 | `a9a17f0f36eea762e88aaa6f39a84a6c4183a8440e3d4d1c0396af044fb3d7ba` |
| `ng-ar-input-21.0.0.tgz` | 26515 | `8d06b10e455449c7c0a3b8318525dc2d1a8fda201d91ebc05a1b861f1fd224fb` |
| `ng-ar-bg-svg-21.0.0.tgz` | 5380 | `274178b0dc3d1ddce1bd5868874d10e7d8e397c69598036aab6f371879bb75bf` |
| `ng-ar-popover-21.0.0.tgz` | 38668 | `269717a16d0af0597e28a8d397ac1d17af32c2bde33c716298b2ab7e5c610659` |
| `ng-ar-dropdown-21.0.0.tgz` | 9972 | `2485e88984a1b1ada67963d992f304a25e319565387a66e08eae69685615883d` |
| `ng-ar-select-21.0.0.tgz` | 10716 | `ebfc7869268d3f60288d8a3495fefac647947e7488e5ba293eecd41ca49f4573` |
| `ng-ar-toggle-21.0.0.tgz` | 6492 | `97bac15226c1dbd103a6e8b633a4c4eec5186f9be12b10e5c1b6ab8c8eb773a3` |
| `ng-ar-directives-21.0.0.tgz` | 7633 | `62e8aadd6897267c300498b7f77e52d6b05fd84dce0769acbf2e78455aada38c` |

## Manual Git and npm release

Review and push the branch, then wait for the CI result before publishing. Keep SVG Icon ahead of Input and preserve all earlier tags.

```bash
git switch upgrade/angular-21
git status --short --branch
git log --oneline 26d1829..HEAD
git diff --stat 26d1829..HEAD
git push -u origin upgrade/angular-21

packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
for pkg in "${packages[@]}"; do
  npm view "@ng-ar/$pkg" versions dist-tags --json --prefer-online
done
for pkg in "${packages[@]}"; do
  npm publish "./dist/ng-ar-$pkg-21.0.0.tgz" --access public --tag angular-21 || break
done
```

Verify the exact version and tag before promoting. If npm accepted a publish and a read returns E404, allow registry propagation and repeat verification.

```bash
verified=true
for pkg in "${packages[@]}"; do
  version=$(npm view "@ng-ar/$pkg@21.0.0" version --prefer-online)
  tag=$(npm view "@ng-ar/$pkg@angular-21" version --prefer-online)
  if [[ $version != 21.0.0 || $tag != 21.0.0 ]]; then
    printf 'Unverified @ng-ar/%s\n' "$pkg" >&2
    verified=false
  fi
done
if "$verified"; then
  for pkg in "${packages[@]}"; do
    npm dist-tag add "@ng-ar/$pkg@21.0.0" latest || break
  done
fi
for pkg in "${packages[@]}"; do
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
done
```
