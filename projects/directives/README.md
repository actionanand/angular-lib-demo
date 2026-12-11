# Directives Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Directives examples](https://actionanand.github.io/angular-lib-demo/directives).

Reusable click-outside, autofocus, ancestor class and pointer behaviors.

## Install (Angular 18.2)

Version 18.0.0 targets Angular 18.2.14 through the end of the 18.2 patch line, with standalone declarations, compatibility NgModules and partial Ivy. Angular 18 is a historical, unsupported release. The commands below apply after publication.

```bash
npm install @ng-ar/directives@18.0.0
```

To follow the Angular 18 release line after the tag is available:

```bash
npm install @ng-ar/directives@angular-18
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

## NgModule compatibility

Import `ArDirectivesModule` from `@ng-ar/directives` for the original module-based integration.


Import `ArDirectivesModule` from `@ng-ar/directives` into the consuming NgModule. For Angular Forms examples, also import FormsModule or ReactiveFormsModule in the consuming module.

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

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-18) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-18/projects/directives/LICENSE) included with the package.
