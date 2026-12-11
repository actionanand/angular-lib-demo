# Angular 19 standalone and signal modernization

The Angular 19 release removes the nine library NgModule wrappers. Existing applications using Angular NgModules can import the standalone components and directives directly. Angular's own forms and animation modules remain appropriate in an NgModule application.

## Public API inventory

The Angular 18 barrel exported the wrapper shown in each row alongside the declarations or services. Angular 19 uses the remaining declaration and provider entry points from the same package name.

| Package | Removed wrapper and source file in `src/lib` | Angular 19 public entry points |
| --- | --- | --- |
| SVG Icon | `SvgIconModule`, `svg-icon.module.ts` | `SvgIconComponent`, `SvgIconRegistryService`, registry provider exports, `SvgLoader`, `SvgHttpLoader`, `provideSvgIcons`, `AngularSvgIconConfig` |
| Material Input | `MdInputModule`, `md-input.module.ts` | `MdInputComponent`, `InputRefDirective` |
| SVG Input | `InputModule`, `input.module.ts` | `InputComponent`, `InputRefDirective`, `icons` |
| SVG Background | `BgSvgModule`, `bg-svg.module.ts` | `BgSvgComponent` |
| Popover | `ArPopoverModule`, `popover-module.ts` | `ArPopover`, `ArPopoverTrigger`, `ArPopoverTarget`, `ArPopoverService`, `ArPopoverRef`, `AR_POPOVER_DATA`, service content declaration, animation, interfaces and types |
| Dropdown | `ArDropdownModule`, `dropdown.module.ts` | `ArDropdownComponent`, `ArDropdownOptionContext` |
| Select | `ArSelectModule`, `select.module.ts` | `ArSelectComponent`, `ArSelectOptionContext` |
| Toggle | `ArToggleModule`, `toggle.module.ts` | `ArToggleComponent`, `ArToggleButtonComponent`, `ArToggleOnComponent`, `ArToggleOffComponent`, `ArToggleActionDirective` |
| Directives | `ArDirectivesModule`, `directives.module.ts` | `ArClickOutsideDirective`, `ArAutofocusDirective`, `ArAncestorClassDirective`, `ArPointerTrackerDirective`, `ArPointerComponent`, `ArPointerPosition` |

For example, remove `ArDropdownModule` from a consumer's imports and use the declaration directly.

```typescript
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ArDropdownComponent } from '@ng-ar/dropdown';
import { ArSelectComponent } from '@ng-ar/select';

@NgModule({ imports: [ReactiveFormsModule, ArDropdownComponent, ArSelectComponent] })
export class FeatureModule {}
```

A standalone component uses the same list in its `imports`. Popover and Select need global CDK overlay CSS. Configure Popover animations with `provideAnimations()` or `provideNoopAnimations()` at bootstrap, or use the corresponding root animation module in an NgModule application.

## Providers

`svg-icon.providers.ts` now owns the existing `AngularSvgIconConfig` and registry and loader provider setup. Consumers previously using `SvgIconModule.forRoot(config)` or relying on `InputModule` providers should initialize the application or route with the appropriate providers.

```typescript
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideSvgIcons, SvgLoader } from '@ng-ar/svg-icon';

// Register once in the application or owning route injector.
const providers = [
  provideHttpClient(withInterceptorsFromDi()),
  provideSvgIcons({ loader: { provide: SvgLoader, useClass: CustomSvgLoader } }),
];
```

The standalone helper continues to share one registry per injector and honors custom loaders. Use the application HTTP client's established interception configuration. A route that provides the registry can inherit that client. The demo keeps HTTP at the root and initializes its registry in the lazy input route.

## Signal and TypeScript changes

| Area | Angular 18 TypeScript | Angular 19 TypeScript |
| --- | --- | --- |
| Click outside, autofocus and ancestor class | Read or write decorator fields | Read `arClickOutsideEnabled()`, `arAutofocus()`, `arAutofocusDelay()`, `arAncestorClass()`, and `arAncestorSelector()`. Supply values through existing template bindings or Angular's input API. |
| Click outside and pointer move | `EventEmitter` | `OutputEmitterRef` supports synchronous emission and `.subscribe(callback)`. For an RxJS consumer, use `outputToObservable()`. |
| Pointer outlet | `pointer.template` | `pointer.template()` returns the optional projected template. |
| Input and Material Input | `wrapper.inputEl` | `wrapper.inputEl()` returns the projected directive after initialization or `undefined` when projection is absent. |
| Demo arrow checkbox | Parent handled change manually | Component's `model(true)` supplies `[(visible)]`; changes update the existing panel input. |

The Directives injection constructors now use Angular's `inject()` context internally. Instantiate these declarations through Angular in tests. Click outside and pointer tracking keep their external listeners in host metadata. Input focus and blur listeners and wrapper focus classes also use host metadata. Autofocus registers its timer cleanup with `DestroyRef`; ancestor cleanup still removes only the classes the directive added. The demo's service close subscription still uses `takeUntilDestroyed`.

The official signal schematics ran in safe mode. The generated output refresh included incidental edits outside Directives; review removed those changes and retained Popover, Dropdown and Select emitter contracts. Popover's panel and trigger keep writable fields and synchronous portal updates. Dropdown, Select and Toggle keep mutable input accessors and synchronous ControlValueAccessor behavior. Model inputs on those controls would change the meaning of silent writes or existing change callbacks. The library uses its existing two-way bindings and uses the model API on the demo checkbox, where each user change represents one model update.

Defaults for change detection, Popover's explicit viewport handling and Dropdown's mutable-list checks stay in place. Popover's public `NgZone` contract covers its CDK position subscription. A future zoneless migration should verify overlay scheduling and in-place collection updates before replacing either path.

## Production source audit

| Item | Libraries | Demo |
| --- | ---: | ---: |
| Components | 14 | 9 |
| Directives | 9 | 0 |
| Pipes | 0 | 0 |
| Custom NgModules | 0 | 0 |
| Signal inputs | 5 | 0 |
| Function outputs | 2 | 0 |
| Model inputs | 0 | 1 |
| Signal queries | 3 | 0 |
| Decorator inputs | 90 | 0 |
| Decorator outputs | 13 | 0 |
| Decorator queries | 8 | 0 |
| `inject()` calls | 8 | 4 |
| OnPush components | 2 | 1 |
| Direct NgZone injections | 1 | 0 |
| Legacy Angular built-in structural directives | 0 | 0 |
| CDK virtual list structural directive | 1 | 0 |

Open templates and dynamic components still use Angular's outlet directives. The generated package metadata identifies every library declaration as standalone and contains zero custom NgModule declarations. The [migration and release report](ANGULAR-19-MIGRATION.md) records test, browser, consumer and archive results.
