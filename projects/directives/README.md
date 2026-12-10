# Directives Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Directives examples](https://actionanand.github.io/angular-lib-demo/directives).

Reusable click-outside, autofocus, ancestor class and pointer behaviors.

## Install (Angular 15.2)

Angular 15 compatibility release 15.0.1. If not yet published, build and install the workspace tarball.

```bash
npm install @ng-ar/directives@15.0.1
```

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


## Demo and validation

Run `npm ci && npm start` from the workspace and select the directives page. The examples consume the built npm entry point.

```bash
npx ng build directives --configuration production
npx ng test directives --watch=false --browsers=ChromeHeadless
npm pack ./dist/directives --pack-destination dist
```

Publish only after passing build and tests. License: MIT (see LICENSE).
