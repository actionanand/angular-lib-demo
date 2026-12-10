# Toggle Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Toggle examples](https://actionanand.github.io/angular-lib-demo/toggle).

Accessible switch with simple, compound and nested component usage.

## Install (Angular 15.2)

Angular 15 compatibility release 15.0.1. If not yet published, build and install the workspace tarball.

```bash
npm install @ng-ar/toggle@15.0.1
```

Import `ArToggleModule` from `@ng-ar/toggle` into the consuming NgModule. For Angular Forms examples, also import FormsModule or ReactiveFormsModule in the consuming module.

## Simple toggle

```html
<ng-ar-toggle [(on)]="enabled" label="Notifications"></ng-ar-toggle>
```

## Compound and custom content

```html
<ng-ar-toggle [(on)]="enabled" [compound]="true">
  <ng-ar-toggle-button></ng-ar-toggle-button>
  <div>
    <ng-ar-toggle-on>Enabled</ng-ar-toggle-on>
    <ng-ar-toggle-off>Disabled</ng-ar-toggle-off>
  </div>
</ng-ar-toggle>

<ng-ar-toggle [(on)]="enabled" [compound]="true">
  <button type="button" [arToggleAction]="true">Change state</button>
</ng-ar-toggle>
```

Nested children receive their nearest toggle through dependency injection. Set compound=true when using custom projected controls to suppress the default switch. A directly projected ng-ar-toggle-button also suppresses the default switch.

## Forms and API

```html
<ng-ar-toggle [formControl]="control" label="Preference"></ng-ar-toggle>
```

Inputs: on (boolean), disabled, label, compound. Outputs: onChange and toggled (boolean). Methods: toggle, setOnState, touch. Implements ControlValueAccessor. Style active switch via --ar-toggle-active. Switches use role=switch, aria-checked and a native button. Custom controls should supply equivalent accessibility semantics.


## Demo and validation

Run `npm ci && npm start` from the workspace and select the toggle page. The examples consume the built npm entry point.

```bash
npx ng build toggle --configuration production
npx ng test toggle --watch=false --browsers=ChromeHeadless
npm pack ./dist/toggle --pack-destination dist
```

Publish only after passing build and tests. License: MIT (see LICENSE).
