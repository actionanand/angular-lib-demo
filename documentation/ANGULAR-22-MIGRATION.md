# Angular 22 migration

The [22.0.1 signal follow-up](ANGULAR-22-SIGNAL-FOLLOWUP.md) records the remaining input migration, patch package checksums and its validation results.

The migration is based on `c88e435d10439218026ebeea2dc0bb363dcd9056`, the verified public `main` head, and was performed on `upgrade/angular-22`. The release compiles its published libraries at Angular 22.0.0. Workspace development and the demo use the latest verified Angular 22 patch.

| Dependency | Angular 21 workspace | Angular 22 workspace |
| --- | --- | --- |
| Framework and compiler-cli | 21.2.27 | 22.3.3 |
| CLI and @angular/build | 21.2.33 | 22.3.1 |
| CDK | 21.2.14 | 22.3.3 |
| ng-packagr | 21.2.7 | 22.3.0 |
| TypeScript | 5.9.3 | 6.0.3 |
| Node types | 22.20.8 | 24.19.5 |
| Node.js development pin | 22.24.0 | 24.24.0 |
| RxJS / tslib | 7.8.2 / 2.9.1 | 7.8.2 / 2.9.1 |
| Vitest / browser provider | 4.1.12 / 4.1.12 | 5.1.2 / 5.1.2 |
| Playwright | 1.66.0 | 1.66.0 |

The workspace engine ranges are `^22.22.3 || ^24.15.0 || ^26.0.0`. TypeScript 6.0.3 and RxJS 7.8.2 satisfy the Angular ranges. Node 24 is the release and Pages artifact job. The CI deployment waits for all three validation jobs. [Angular compatibility matrix](https://angular.dev/reference/versions)

## Official migrations

```bash
npx ng update @angular/core --migrate-only --from 21.2.27 --to 22.3.3 --allow-dirty
npx ng update @angular/cli --migrate-only --from 21.2.33 --to 22.3.1 --allow-dirty
npx ng update @angular/cdk --migrate-only --from 21.2.14 --to 22.3.3 --allow-dirty
npx ng generate @angular/core:inject-migration --path projects/popover/src/lib
npx ng generate @angular/core:service-migration --path projects
```

The Core migration explicitly selected XHR to retain the previous HTTP backend. Its generated blanket diagnostic suppressions were removed, and strict TypeScript and template checking remain enabled. The TypeScript 6 configuration uses bundler resolution and explicit relative path mappings. Legacy Karma migration and the older application builder migration had no targets to move. The ng-packagr builder is retained for the minimum-version release build.

## Architecture and public API

The implementation touched 17 components, three directives and three services. Library and demo source use standalone declarations and Angular’s default zoneless scheduler. Signal inputs, outputs, view and content queries, and linked state replace eligible decorators. The existing writable Background and Popover properties backed by linked signals still accept programmatic updates. A subsequent Angular binding update supplies the new value.

- SVG Icon, Input and Material Input expose their converted presentation inputs as signals. For example, read `icon.src()` in TypeScript; update the value through a template binding or `ComponentRef.setInput('src', url)`. SVG Icon still honors the mutable style-map contract.
- Dropdown and Select expose converted presentation inputs and queries as callable signals. Component events use `output()`; `.subscribe()` remains available and `outputToObservable()` adapts them to RxJS. Writable value and collection APIs stay in place. The CVA integration covers Reactive Forms, Template-driven Forms and Angular’s Signal Forms compatibility bridge.
- Toggle’s `checked` model supplies native `FormCheckboxControl` integration and `[(checked)]`. `[(on)]` and its synchronous change event remain supported. Existing CVA callback methods remain available. Angular’s native form-control integration supplies Reactive Forms and Template-driven Forms bindings. Read `disabled()`, `label()`, `compound()` and `projectedButton()` as signals. Replace a TypeScript call to `touch()` with `markTouched()`. The `touch` output notifies the form.
- Input and MD Input keep their projected native element as the form control. The Home route uses native `[formField]` bindings and an email schema. The Toggle demo has a Signal Forms preference field. The regression tests cover reset, touched, dirty, readonly and disabled state on Toggle, plus selection and reset through the Dropdown and Select bridges.
- Popover reads its template through a signal query. Trigger `opened` and `closed` outputs use `output()`. The panel’s Observable-compatible close emitter and service `afterClosed$` preserve their subscribers. Overlay placement, arrow geometry, service injectors and native CSS animations remain in place. Read `popover.surface()` for the converted surface input.
- Popover Service and Input Service use root-provided `@Service()`. The SVG HTTP loader uses `@Service({autoProvided: false})` with functional injection. The explicit SVG registry factory still supports scoped custom loaders, ancestor registry reuse and its public constructor.

### Compatibility exceptions

| Remaining pattern | Reason |
| --- | --- |
| 22 decorator inputs | Preserve writable control properties, SVG style-map updates, or synchronous Popover setter and geometry contracts. |
| One decorator output | Popover panel `close` supports its legacy RxJS lifecycle. |
| One constructor DI service and `@Injectable()` | SVG registry’s explicit factory and public constructor accept provider parameters and preserve registry scope. |
| Two eager components | Dropdown preserves in-place option-array checks and stable duplicate rows. SVG Icon preserves the mutable style differ for external consumers. |
| One `NgClass` and three `NgStyle` template bindings | Popover accepts mutable panel class and style maps. Background combines its sanitized style with the existing layout style map. |
| Explicit Popover rendering and retained `NgZone` member | CDK portal geometry is synchronized before requesting a position update. The deprecated zone member remains typed for compatibility. Rendering does not call `NgZone.run()`. |
| RxJS in SVG and Popover | Keep HTTP cache and cancellation semantics, overlay events, and public observable completion. |
| ng-packagr, Sass `@import`, and older test-host declarations | Match the existing packaging floor and preserve the current styling and test fixtures. |

Production sources have no legacy NgIf/NgFor/NgSwitch, decorator-based queries or host listeners, authored NgModules, CommonModule aggregators, legacy animation engine, Jasmine, Karma or Zone.js installation. Select retains CDK virtualization.

## Build and validation

| Node.js | Clean install | Production workspace build | Vitest in real Chromium |
| --- | --- | --- | --- |
| 22.24.0 | Passed | Passed | 46 passed, 0 failed |
| 24.24.0 | Passed | Passed | 46 passed, 0 failed |
| 26.15.0 | Passed | Passed | 46 passed, 0 failed |

| Consumer Angular / CDK | Change detection | Integrity, compilation, desktop and mobile routes, and forms |
| --- | --- | --- |
| 22.0.0 / 22.0.0 | Default zoneless | Passed |
| 22.1.8 / 22.1.8 | Default zoneless | Passed |
| 22.2.7 / 22.2.7 | Default zoneless | Passed |
| 22.3.3 / 22.3.3 | Default zoneless | Passed |
| 22.3.3 / 22.3.3 | Explicit Zone.js | Passed |

Independent workspaces installed the same nine tarballs. Their lockfile integrity values matched the generated archives. They compiled and exercised all six demo routes and a separate route for Signal, Reactive and Template-driven Forms. Runtime checks confirmed the consumer’s configured Zone.js mode.

The workspace demo passed real Chrome route, refresh, keyboard, focus, and visual checks at 1440×1000 and 390×844. Select rendered 12 rows for 10,000 options. Popover passed 125%, 150% and 200% emulated zoom checks, live arrow and overlay interactions, and CSS entry, exit and reduced-motion checks. The Directives input retained a single inset focus edge at both viewports. The Pages base path and index-based SPA fallback were verified locally.

The axe WCAG A/AA scan covered six default route states at both sizes on Angular 21 and Angular 22. Each version reported one existing Home-page contrast finding at each size and zero findings on the other five routes. This is an automated baseline comparison. Screenshots and axe results are in `C:/Users/meeta/AppData/Local/Temp/angular22-validation/`, including `screenshots/manual-after-desktop.png`, `directives-focus-390.png` and `axe-results.json`.

The implementation is `ef197b4edd15dc92ed3f8fe4f6c8bfdd2e2f6d48`. Use `git diff --name-status c88e435..HEAD` for the exact changed-file inventory. Local commits do not trigger the remote GitHub workflow.

Audit reported **zero production and zero full-workspace findings** at the time of validation. The initial demo bundle is **338.32 kB** versus **312.87 kB** on Angular 21, an increase of 25.45 kB (8.1%). The CLI estimated initial transfer is 90.64 kB. The existing budgets passed.

## Release artifacts

`npm run pack:libs` builds in an isolated temporary directory with Angular framework, CDK, compiler-cli and ng-packagr at 22.0.0 and writes the tarballs to `dist/`. The archives have Angular 22.0.0 partial Ivy metadata, declarations, license, README and valid package entry points. Angular and CDK peers use `^22.0.0`; Input's SVG Icon peer uses `^22.0.0`.

| Filename | Bytes | SHA-256 |
| --- | ---: | --- |
| ng-ar-bg-svg-22.0.0.tgz | 5943 | 5adba01ec5ce2cfe967906c63060c460f69423fe901a9ae602a132f6d159b13e |
| ng-ar-directives-22.0.0.tgz | 7617 | dc528fddc4d48829382a4fb5a3f5ade6116ad9b4649499ed32876b9c2fd6d3f6 |
| ng-ar-dropdown-22.0.0.tgz | 10919 | 6e804718cf575c923c0871b2dbddca565ceb469c00614a1003b9047626753a71 |
| ng-ar-input-22.0.0.tgz | 26706 | 26c8d84e8b831e3bceb89f641eb088bffa0305e3f2f1f099563c292156b17911 |
| ng-ar-md-input-22.0.0.tgz | 5302 | e7b5035c271f3511882b3c63c2dddefe93bc8ae31c16fb3f6160f102d1dea0f1 |
| ng-ar-popover-22.0.0.tgz | 42142 | fb84914f156a167c2c54c0eee6cca8c2195ddb504ff8a2a1200c838d0c62f461 |
| ng-ar-select-22.0.0.tgz | 11585 | a2d8b5adac32ef06b3e7aa160bfe96325070129da9f6f4624eaa0d67f8edd9b7 |
| ng-ar-svg-icon-22.0.0.tgz | 14747 | e8d8a6c744785825b515241d92ae18677cb1b236e57693a54f1d80e125c880d8 |
| ng-ar-toggle-22.0.0.tgz | 7107 | 08dd139b1700ba39a3f9d68f0b209efe4caff90f4768ee54d055bc7bdce821c5 |

## Manual release from WSL2

Review the branch and open the PR. Keep deployment and npm publication manual until validation is reviewed.

```bash
git switch upgrade/angular-22
git status --short --branch
git diff --name-status c88e435..HEAD
git push -u origin upgrade/angular-22
gh pr create --base main --head upgrade/angular-22 --fill
gh pr checks --watch
```

Once reviewed, verify the checksums above and check for existing registry versions before publishing. SVG Icon precedes Input.

```bash
packages=(svg-icon md-input input bg-svg popover dropdown select toggle directives)
sha256sum ./dist/ng-ar-*-22.0.0.tgz
for pkg in "${packages[@]}"; do
  npm view "@ng-ar/$pkg" versions dist-tags --json --prefer-online
done
for pkg in "${packages[@]}"; do
  npm publish "./dist/ng-ar-$pkg-22.0.0.tgz" --access public --tag angular-22 || break
done
```

Verify version, tag and archive integrity before changing `latest`. A temporary lookup failure following a successful publish may mean registry propagation is still in progress.

```bash
verify_angular_22() {
  local pkg version tag expected actual
  for pkg in "${packages[@]}"; do
    version=$(npm view "@ng-ar/$pkg@22.0.0" version --prefer-online) || return 1
    tag=$(npm view "@ng-ar/$pkg@angular-22" version --prefer-online) || return 1
    expected=$(openssl dgst -sha512 -binary "./dist/ng-ar-$pkg-22.0.0.tgz" | openssl base64 -A) || return 1
    actual=$(npm view "@ng-ar/$pkg@22.0.0" dist.integrity --prefer-online) || return 1
    [[ $version == 22.0.0 && $tag == 22.0.0 && $actual == "sha512-$expected" ]] || return 1
    printf 'Verified @ng-ar/%s\n' "$pkg"
  done
}
if verify_angular_22; then
  for pkg in "${packages[@]}"; do
    npm dist-tag add "@ng-ar/$pkg@22.0.0" latest || break
  done
fi
for pkg in "${packages[@]}"; do
  npm dist-tag ls "@ng-ar/$pkg" --prefer-online
done
```

Verify `angular-21`, `angular-20`, and all historical tags after publication. After your review and approval, merge the PR and fast-forward the Pages branch.

```bash
gh pr merge --merge
git fetch origin
git switch main-github
git pull --ff-only origin main-github
git merge --ff-only origin/main
git push origin main-github
gh run list --workflow angular-lib-web.yml --branch main-github --limit 5
curl -fsS https://actionanand.github.io/angular-lib-demo/ | rg 'href="/angular-lib-demo/"'
```
