# Angular 22 signal follow-up

This follow-up starts at `bfc461b` on `upgrade/angular-22`. SVG Icon, Popover, Dropdown, Select and Toggle are prepared at 22.0.1. MD Input, Input, BG SVG and Directives use their existing 22.0.0 packages. Input's SVG Icon peer range, `^22.0.0`, accepts the patch without a coordinated Input release. The demo remains private.

## Compatibility

The 22 migrated inputs keep their public template names. Existing imperative properties keep their original names and assignability. Popover processes geometry, class and arrow updates in the change-detection pass and keeps its imperative setters synchronous. The template `(close)` output uses `output()`. The public `close` EventEmitter still accepts RxJS operators, direct emissions and replacement, and completes at panel destruction.

Dropdown and Select share their value state between the public setter, template binding and CVA. Programmatic writes do not emit a user selection. Toggle keeps the `checked` model for Signal Forms and implements `on` as a compatibility alias that writes to that model. A write to `on` retains the model notification behavior. User interaction invokes the registered CVA callback and each public interaction event once.

## Source audit at the first migration commit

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

## Final compatibility cleanup

Dropdown retains a writable `options: readonly T[]` property and the `[options]` alias. Internally, an instance getter and setter use signal state and schedule a check on assignment. The TypeScript declaration remains a field so subclasses that override it with a field still compile. During normal Angular initialization the adapter adopts the subclass's initial value.

The published 22.0.0 Dropdown used a plain options field and eager change detection. Its assignments could become visible on a later eager check but did not themselves notify the zoneless scheduler. In 22.0.1, `dropdown.options = replacement` schedules a render. A same-reference mutation such as `options.push(item)` still needs an Angular notification. A bound event on the owning view or an explicit `dropdown.options = options` can supply it. The tests wait for fixture stability and check the DOM before and after those notifications.

The published 22.0.0 SVG Icon used eager checks with a mutable style differ. In 22.0.1 the differ still sees in-place edits during an Angular check involving the icon or its host. An idle zoneless app leaves these edits pending until a notification. Reassign `icon.svgStyle = styles` to schedule a check after editing. The tests also verify that a normal input update picks up pending edits, and that assigning `null` removes the styles.

Replacing `panel.close` now moves the template and trigger listeners to the replacement. In 22.0.0, Angular and the trigger subscribed to the emitter that was present when they initialized. Existing RxJS subscriptions stay with their own emitter. The panel emits a final close and completes the active emitter on destruction. Queued callbacks from a disconnected emitter are ignored, including when the same emitter is later reinstalled.

### Final audit

| Explicit Angular API | Production before → after | Tests before → after |
| --- | ---: | ---: |
| `@Input`, `@Output` | 0 → 0 | 0 → 0 |
| Decorator queries | 0 → 0 | 4 → 0 |
| Explicit OnPush | 3 → 0 | 0 → 0 |
| Explicit Eager | 0 → 0 | 8 → 0 |
| `@Injectable` and constructor DI | 1 each → 1 each | 0 → 0 |
| `NgClass` | 0 → 0 | 0 → 0 |
| `NgStyle` | 1 → 1 | 0 → 0 |
| Legacy Angular structural flow | 0 → 0 | 0 → 0 |
| App/library-declared `@NgModule` | 0 → 0 | 0 → 0 |
| `RouterTestingModule` | 0 → 0 | 1 → 0 |

The SVG registry's [decorator and constructor](../projects/svg-icon/src/lib/services/svg-icon-registry/svg-icon-registry.service.ts#L11) remain at lines 11 and 18–22. The [provider factory](../projects/svg-icon/src/lib/services/svg-icon-registry/svg-icon-registry.service.ts#L89) reuses ancestor registries and respects local loader configuration. BG SVG retains its [combined bindings](../projects/bg-svg/src/lib/bg-svg/bg-svg.component.html#L1) and [NgStyle import and registration](../projects/bg-svg/src/lib/bg-svg/bg-svg.component.ts#L5) at lines 5 and 11 for the writable map and trusted CSS contracts described above.

Popover retains `EventEmitter` in the [panel interface](../projects/popover/src/lib/popover-interfaces.ts#L38) and [public field and adapter](../projects/popover/src/lib/popover.ts#L264) at lines 264–265, 279, 283–284 and 289. It supplies the existing RxJS subscription, replacement and completion contract while the template output uses `output()`. The compatibility tests use real emitters for [replacement](../projects/popover/src/lib/popover.spec.ts#L253) and asynchronous delivery.

Reactive Forms uses Angular's `ReactiveFormsModule` in the [Dropdown demo](../projects/ngx-testing-app/src/app/pages/library-demos/dropdown-demo.component.ts#L7), [Select demo](../projects/ngx-testing-app/src/app/pages/library-demos/select-demo.component.ts#L8), and the [Dropdown](../projects/dropdown/src/lib/dropdown.spec.ts#L8), [Input](../projects/input/src/lib/input/input.component.spec.ts#L14), [MD Input](../projects/md-input/src/lib/md-input/md-input.component.spec.ts#L11), and [Toggle](../projects/toggle/src/lib/toggle.spec.ts#L9) test hosts. The modules provide form directives in standalone components. Select's [CDK virtual loop](../projects/select/src/lib/select.component.html#L14) and [connected overlay](../projects/select/src/lib/select.component.ts#L13) supply virtualization and positioning. Popover's [focus trap](../projects/popover/src/lib/popover.ts#L33) and [service outlet](../projects/popover/src/lib/popover-service.ts#L86) supply focus containment and dynamic content. The [public Popover zone property](../projects/popover/src/lib/popover.ts#L37) remains for TypeScript compatibility.

## Validation

The 52 existing tests and three new regression tests passed in Chrome on Node.js 22.24.0, 24.24.0 and 26.15.0. The new cases cover automatic Dropdown assignment, Popover emitter replacement and stale asynchronous close callbacks. The existing SVG Icon and Dropdown mutation cases now exercise scheduler notifications with fixture stability.

| Packaged consumer | Change detection | Integrity, build, desktop and mobile routes, forms |
| --- | --- | --- |
| Angular and CDK 22.0.0 | Default zoneless | Passed |
| Angular and CDK 22.1.8 | Default zoneless | Passed |
| Angular and CDK 22.2.7 | Default zoneless | Passed |
| Angular and CDK 22.3.3 | Default zoneless | Passed |
| Angular and CDK 22.3.3 | Explicit Zone.js | Passed |

Each consumer installed the five patch archives and four existing 22.0.0 archives, then matched all nine lockfile integrity values against those files. The browser exercised Signal Forms, Reactive Forms and Template-driven Forms and confirmed the configured Zone.js mode in each consumer.

Browser checks covered the six routes at 1440×1000 and 390×844, including keyboard navigation, focus restoration, overlay dismissal and arrow changes. Select rendered 12 rows for 10,000 options. Popover passed 125%, 150% and 200% zoom checks and honored reduced motion for entry and exit. The Directives input retained a single inset focus border. The automated axe WCAG A/AA scan found zero violations across both viewports and all six default route states after the Home button contrast fix. Both the full-workspace and production-only npm dependency audits reported zero vulnerabilities.

## Release archives

Run `npm run pack:libs -- svg-icon popover dropdown select toggle` from the repository root to reproduce the patch build. The final cleanup regenerated the Dropdown and Popover archives. The archives use Partial-Ivy declarations stamped by Angular 22.0.0. Their Angular peers use `^22.0.0`, including CDK where required. The four unchanged 22.0.0 archives match the checksums in the original migration report.

| Archive | Bytes | SHA-256 |
| --- | ---: | --- |
| ng-ar-dropdown-22.0.1.tgz | 12103 | `f72235f6f7dc7415150175e11195f761b063228cc4fa6c11b80237ca7f2aa923` |
| ng-ar-popover-22.0.1.tgz | 44727 | `59f4b6d27d1fba3dff9571b82a6f46cf6206b071fcd06c5a4e35c5a8b167a091` |
| ng-ar-select-22.0.1.tgz | 12519 | `243cf6bde83076a6b7f1682732d59fff5486f1e9b8004703e69b9c27ce34cd7d` |
| ng-ar-svg-icon-22.0.1.tgz | 14795 | `aebf329fd8984cffb28c84eecb15d8db0837e7d1461dcd741a5eba63ae6c70dd` |
| ng-ar-toggle-22.0.1.tgz | 7309 | `a03b8c125270ec34c084980cac7111a1912396cde6ff2d97ab8989ce873866a3` |
