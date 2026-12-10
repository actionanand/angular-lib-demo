# Angular Material Icon Input

`@ng-ar/md-input` — decorate native input fields with Material Icons and focus styling.

**[Live demo](https://actionanand.github.io/angular-lib-demo/) · [Source and issues](https://github.com/actionanand/angular-lib-demo)**

## Compatibility

This release (`15.0.2`) targets Angular 15.2.10–15.2.x and uses NgModules and partial Ivy compilation. Angular 15 is a historical, unsupported Angular release. Use the `angular-15` npm tag for this compatibility line rather than assuming `latest` targets Angular 15.

## Install

```bash
npm install @ng-ar/md-input@15.0.2
```

Import MdInputModule into the NgModule that owns your form:

```typescript
import { NgModule } from '@angular/core';
import { MdInputModule } from '@ng-ar/md-input';

@NgModule({ imports: [MdInputModule] })
export class FormFeatureModule {}
```

Load the Material Icons font in your application's index.html (or host the font locally):

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons">
```

This package uses Material Icons, not Angular Material form fields. It does not require @angular/material.

## Basic usage

```html
<label for="email">Email</label>
<ng-ar-md-input icon="mail">
  <input id="email" type="email" name="email" placeholder="you@example.com">
</ng-ar-md-input>
```

![Material icon input example](https://raw.githubusercontent.com/actionanand/angular-lib-demo/main/projects/md-input/src/lib/assets/images/ngar-md-in.PNG)

## Angular Forms

Import ReactiveFormsModule in the consuming module for reactive forms, or FormsModule for ngModel. Attach bindings and validation to the native input, not the wrapper.

```typescript
import { FormControl, Validators } from '@angular/forms';

email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
```

```html
<label for="contact-email">Email</label>
<ng-ar-md-input icon="mail">
  <input id="contact-email" type="email" [formControl]="email">
</ng-ar-md-input>
```

## Inputs and styling

| Input | Default | Purpose |
|---|---|---|
| `icon` | edit | Material Icons ligature name |

Place one native input inside the wrapper. The native control retains its own type, disabled state, validation, label association and keyboard behavior. The wrapper tracks focus for its visual styling. Browse the [Material Icons catalog](https://fonts.google.com/icons).

Use the built-in green theme on an ancestor:

```html
<div class="md-input-green-theme">
  <label for="website">Website</label>
  <ng-ar-md-input icon="language">
    <input id="website" type="url" placeholder="https://example.com">
  </ng-ar-md-input>
</div>
```


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15) for building, testing and release instructions. To run the examples locally, use Node 18.20.8, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-15/projects/md-input/LICENSE) included with the package.
