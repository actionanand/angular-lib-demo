# Directives Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Directives examples](https://actionanand.github.io/angular-lib-demo/directives).

Reusable click-outside, autofocus, ancestor class and pointer behaviors.

## Install (Angular 20.3)

Version 20.0.0 targets Angular 20.3.36 through the end of the 20.3 patch line. It ships standalone declarations and partial Ivy for zoneless and Zone.js applications. Angular 20 is a historical, unsupported release. The install commands apply after publication.

```bash
npm install @ng-ar/directives@20.0.0
```

To follow the Angular 20 release line after the tag is available:

```bash
npm install @ng-ar/directives@angular-20
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArAutofocusDirective, ArPointerComponent } from '@ng-ar/directives';

@Component({
  standalone: true,
  imports: [ArAutofocusDirective, ArPointerComponent],
  template: `<input arAutofocus><ng-ar-pointer></ng-ar-pointer>`
})
export class ExampleComponent {}
```

Import the directives and pointer component used by your template.

## Upgrade from Angular 18

Replace `ArDirectivesModule` with direct imports of the standalone declarations used by the consuming feature. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { ArAutofocusDirective, ArClickOutsideDirective, ArAncestorClassDirective, ArPointerTrackerDirective, ArPointerComponent } from '@ng-ar/directives';

@NgModule({ imports: [ArAutofocusDirective, ArClickOutsideDirective, ArAncestorClassDirective, ArPointerTrackerDirective, ArPointerComponent] })
export class FeatureModule {}
```

Use `directive.arClickOutsideEnabled()`, `arAutofocus()`, `arAutofocusDelay()`, `arAncestorClass()` and `arAncestorSelector()` for TypeScript reads. Update those values by changing the bound expression or with `componentRef.setInput(...)` in a test host, and keep the existing template binding names. The `arClickOutside` and `arPointerMove` emitters support `.subscribe(callback)`, with automatic cleanup when their owner is destroyed. They no longer expose RxJS EventEmitter methods. Read the pointer component’s optional projected template with `pointer.template()`.

## Usage

```html
<div arClickOutside (arClickOutside)="close()">Content</div>
<input [arAutofocus]="true" [arAutofocusDelay]="100">

<div class="wrapper">
  <span arAncestorSelector=".wrapper" arAncestorClass="highlight">Text</span>
</div>

<div arPointerTracker #tracker="arPointerTracker" (arPointerMove)="position = $event">
  {{ tracker.position.localX }}, {{ tracker.position.localY }}
</div>
```

Pointer template example:

```html
<ng-ar-pointer>
  <ng-template let-x="x" let-y="y" let-type="pointerType">
    {{ x }}, {{ y }} ({{ type }})
  </ng-template>
</ng-ar-pointer>
```

| API | Behavior |
|---|---|
| arClickOutside | Emits a MouseEvent for clicks outside the host; arClickOutsideEnabled controls it |
| arAutofocus | Boolean; arAutofocusDelay sets delay in milliseconds |
| arAncestorClass | Space-separated CSS classes; arAncestorSelector identifies closest matching ancestor |
| arPointerTracker | Exported as arPointerTracker; arPointerMove emits coordinates |
| ng-ar-pointer | Projects a TemplateRef with x, y, localX, localY and pointerType context |

Coordinates x/y are viewport-relative; localX/localY are host-relative. The pointer directive supports mouse, pen and touch pointer events. Ancestor classes added by the directive are cleaned up when it is destroyed. Avoid multiple directives independently managing the same ancestor class. Autofocus timers are cancelled on destruction.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-20) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-20/projects/directives/LICENSE) included with the package.
