# Toggle Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Toggle examples](https://actionanand.github.io/angular-lib-demo/toggle).

Accessible switch with simple, compound and nested component usage.

## Install (Angular 20.3)

Version 20.0.0 targets Angular 20.3.36 through the end of the 20.3 patch line. It ships standalone declarations and partial Ivy for zoneless and Zone.js applications. Angular 20 is a historical, unsupported release. The install commands apply after publication.

```bash
npm install @ng-ar/toggle@20.0.0
```

To follow the Angular 20 release line after the tag is available:

```bash
npm install @ng-ar/toggle@angular-20
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArToggleComponent } from '@ng-ar/toggle';

@Component({
  standalone: true,
  imports: [ArToggleComponent],
  template: `<ng-ar-toggle label="Notifications"></ng-ar-toggle>`
})
export class ExampleComponent {}
```

Import the declarations used by your template. Use `ReactiveFormsModule` for form controls.

## Upgrade from Angular 18

Replace `ArToggleModule` with direct imports of the standalone declarations used by the consuming feature. Import `FormsModule` or `ReactiveFormsModule` if the feature uses Angular Forms. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective } from '@ng-ar/toggle';

@NgModule({ imports: [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective] })
export class FeatureModule {}
```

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

Import ReactiveFormsModule in the consuming NgModule and declare a FormControl<boolean>, for example new FormControl(false, { nonNullable: true }). Import FormsModule for ngModel. Inputs: on (boolean), disabled, label, compound. Outputs: onChange and toggled (boolean). Methods: toggle, setOnState, touch. Implements ControlValueAccessor. Style active switch via --ar-toggle-active. Switches use role=switch, aria-checked and a native button. Custom controls should supply equivalent accessibility semantics.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-20) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-20/projects/toggle/LICENSE) included with the package.
