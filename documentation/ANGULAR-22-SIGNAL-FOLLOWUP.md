# Angular 22 signal follow-up

This follow-up starts at `bfc461b` on `upgrade/angular-22`. SVG Icon, Popover, Dropdown, Select and Toggle are prepared at 22.0.1. MD Input, Input, BG SVG and Directives use their existing 22.0.0 packages. Input's SVG Icon peer range, `^22.0.0`, accepts the patch without a coordinated Input release. The demo remains private.

## Compatibility

The 22 migrated inputs keep their public template names. Existing imperative properties keep their original names and assignability. Popover processes geometry, class and arrow updates in the change-detection pass and keeps its imperative setters synchronous. The template `(close)` output uses `output()`. The public `close` EventEmitter still accepts RxJS operators, direct emissions and replacement, and completes at panel destruction.

Dropdown and Select share their value state between the public setter, template binding and CVA. Programmatic writes do not emit a user selection. Toggle keeps the `checked` model for Signal Forms and implements `on` as a compatibility alias that writes to that model. A write to `on` retains the model notification behavior. User interaction invokes the registered CVA callback and each public interaction event once.

## Source audit

Counts cover the nine libraries and demo, using production `.ts` and `.html` files. Each row counts declarations or template uses. Imports and ordinary constructors without Angular injection are excluded.

| Angular API | At `bfc461b` | After |
| --- | ---: | ---: |
| Decorator inputs | 22 | 0 |
| Decorator outputs | 1 | 0 |
| `@Injectable()` | 1 | 1 |
| Constructor-based DI | 1 | 1 |
| Decorator queries | 0 | 0 |
| Explicit eager change detection | 2 | 0 |
| `NgClass` | 1 | 0 |
| `NgStyle` | 3 | 1 |
| Legacy structural control flow | 0 | 0 |
| `@NgModule` | 0 | 0 |

- [SVG registry decorator and constructor](../projects/svg-icon/src/lib/services/svg-icon-registry/svg-icon-registry.service.ts#L11) remain at lines 11 and 18. Angular 22 rejects constructor injection in `@Service()`, including with `autoProvided: false`. Functional `inject()` would require an injection context for construction and change the public four-argument constructor. Automatic service provision would also change how registry factories share ancestor instances and honor the configured loader. A future breaking release could replace direct construction with a provider or explicit registry factory and declare a constructor-free service.
- [BG SVG's `NgStyle` binding](../projects/bg-svg/src/lib/bg-svg/bg-svg.component.html#L1) and its [import and metadata](../projects/bg-svg/src/lib/bg-svg/bg-svg.component.ts#L5) remain at lines 1, 5 and 11. They combine a publicly writable trusted declaration string with a separately writable map. Native property bindings cover only a fixed set of keys. A single native style map would require parsing the trusted string, implementing CSS conflict and unit handling, and preserving map mutations. A future major could expose a single typed read-only style map and retire the trusted declaration setter.

SVG Icon and Dropdown now use the default OnPush strategy. Their existing differ and row identity logic still recognizes same-reference mutations during an Angular check. Imperative SVG style replacements explicitly schedule a check. The browser regressions exercise both mutation and replacement.

Test fixtures are counted separately. Four decorator queries and eight eager declarations appear both before and after. These hosts model imperative access, projected content, or eager consumers while the actual libraries run with their own metadata. Signal queries and the default OnPush strategy are alternatives for fixture-only modernization.

| Test file | Decorator queries | Eager declarations |
| --- | --- | --- |
| [Directives](../projects/directives/src/lib/directives.spec.ts#L7) | — | 7 |
| [Dropdown](../projects/dropdown/src/lib/dropdown.spec.ts#L8) | 15 | 8 |
| [Input](../projects/input/src/lib/input/input.component.spec.ts#L14) | — | 14 |
| [MD Input](../projects/md-input/src/lib/md-input/md-input.component.spec.ts#L11) | — | 11 |
| [Demo app](../projects/ngx-testing-app/src/app/app.component.spec.ts#L11) | — | 11 |
| [Popover service](../projects/popover/src/lib/popover-service.spec.ts#L9) | — | 9 |
| [Popover](../projects/popover/src/lib/popover.spec.ts#L16) | 20, 21, 22 | 16 |
| [Toggle](../projects/toggle/src/lib/toggle.spec.ts#L9) | — | 9 |

## Validation

All 46 existing tests and six regression cases passed in Chrome on Node.js 22.24.0, 24.24.0 and 26.15.0. The cases cover all 22 alias migrations, imperative writes, same-reference collection changes and Popover's close lifecycle. The SVG Icon, Dropdown and Popover suites were repeated on all three runtimes after checking their published TypeScript signatures.

| Packaged consumer | Change detection | Integrity, build, desktop and mobile routes, forms |
| --- | --- | --- |
| Angular and CDK 22.0.0 | Default zoneless | Passed |
| Angular and CDK 22.1.8 | Default zoneless | Passed |
| Angular and CDK 22.2.7 | Default zoneless | Passed |
| Angular and CDK 22.3.3 | Default zoneless | Passed |
| Angular and CDK 22.3.3 | Explicit Zone.js | Passed |

Each consumer installed the five patch archives and four existing 22.0.0 archives, then matched all nine lockfile integrity values against those files. The browser exercised Signal Forms, Reactive Forms and Template-driven Forms and confirmed the configured Zone.js mode in each consumer.

Browser checks covered the six routes at 1440×1000 and 390×844, including keyboard navigation, focus restoration, overlay dismissal and arrow changes. Select rendered 12 rows for 10,000 options. Popover passed 125%, 150% and 200% zoom checks and honored reduced motion for entry and exit. The Directives input retained a single inset focus border. The automated axe WCAG A/AA scan found zero violations across both viewports and all six default route states after the Home button contrast fix.

## Release archives

Run `npm run pack:libs -- svg-icon popover dropdown select toggle` from the repository root to reproduce the patch build. The archives use Partial-Ivy declarations stamped by Angular 22.0.0. Their Angular peers use `^22.0.0`, including CDK where required. The four unchanged 22.0.0 archives match the checksums in the original migration report.

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| ng-ar-dropdown-22.0.1.tgz | 11280 | `8e4bffd2a653379b52594465a364bd7c67252e611f2ae89da0d11f7866b5b1f2` |
| ng-ar-popover-22.0.1.tgz | 43988 | `1e8a4f5e087fe82a456e4db895396cc433b8ac107a45709a9f61cc2e19dac7c3` |
| ng-ar-select-22.0.1.tgz | 12519 | `243cf6bde83076a6b7f1682732d59fff5486f1e9b8004703e69b9c27ce34cd7d` |
| ng-ar-svg-icon-22.0.1.tgz | 14795 | `aebf329fd8984cffb28c84eecb15d8db0837e7d1461dcd741a5eba63ae6c70dd` |
| ng-ar-toggle-22.0.1.tgz | 7309 | `a03b8c125270ec34c084980cac7111a1912396cde6ff2d97ab8989ce873866a3` |
