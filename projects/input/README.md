# Angular SVG Input

`@ng-ar/input` — decorate native input fields with built-in or custom SVG icons.

**[Live demo](https://actionanand.github.io/angular-lib-demo/) · [Source and issues](https://github.com/actionanand/angular-lib-demo)**

## Compatibility

Version 20.0.0 targets Angular 20.3.36 through the end of the 20.3 patch line. It ships standalone declarations and partial Ivy for zoneless and Zone.js applications. Angular 20 is a historical, unsupported release. The install commands apply after publication.

## Install

```bash
npm install @ng-ar/svg-icon@20.0.0 @ng-ar/input@20.0.0
```

To follow the Angular 20 release line after the tag is available:

```bash
npm install @ng-ar/svg-icon@angular-20 @ng-ar/input@angular-20
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { InputComponent, InputRefDirective } from '@ng-ar/input';

@Component({
  standalone: true,
  imports: [InputComponent, InputRefDirective],
  template: `<ng-ar-input><input type="email"></ng-ar-input>`
})
export class ExampleComponent {}
```

Configure `provideHttpClient()` and `provideSvgIcons()` from the Angular HTTP and svg-icon entry points. Import both input declarations so projected native inputs keep focus tracking.

```ts
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideSvgIcons } from '@ng-ar/svg-icon';

export const appConfig: ApplicationConfig = {
  providers: [provideHttpClient(), provideSvgIcons()]
};
```

## Upgrade from Angular 18

Replace `InputModule` with direct imports of the standalone declarations used by the consuming feature. Import `FormsModule` or `ReactiveFormsModule` if the feature uses Angular Forms. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { InputComponent, InputRefDirective } from '@ng-ar/input';

@NgModule({ imports: [InputComponent, InputRefDirective] })
export class FeatureModule {}
```

Configure `provideHttpClient()` and `provideSvgIcons()` once per application or route injector. Both helpers may be put in the root NgModule’s `providers`. To preserve class-based HTTP interceptors, pass `withInterceptorsFromDi()` to `provideHttpClient` when configuring the application client. Route-scoped SVG providers can reuse the application HTTP client.

## Built-in icon

```html
<label for="username">Username</label>
<ng-ar-input icon="user">
  <input id="username" type="text" autocomplete="username">
</ng-ar-input>
```

![SVG input examples](https://raw.githubusercontent.com/actionanand/angular-lib-demo/main/projects/input/assets/images/ar-svg-input.PNG)

## Custom SVG

```html
<div class="input-green-theme">
  <label for="email">Email</label>
  <ng-ar-input src="assets/images/blue-mail.svg"
    [isSrcUrl]="true" [isIconColorChange]="false">
    <input id="email" type="email" placeholder="you@example.com">
  </ng-ar-input>
</div>
```

Use only trusted SVG assets. The green theme is applied by placing input-green-theme on an ancestor. Set isIconColorChange to false when the icon should retain its original color.

## Angular Forms

Import ReactiveFormsModule (or FormsModule for ngModel) in the consuming NgModule. Bind the native input, not the wrapper.

```typescript
import { FormControl, Validators } from '@angular/forms';

email = new FormControl('', { nonNullable: true, validators: [Validators.email] });
```

```html
<label for="contact">Contact email</label>
<ng-ar-input icon="email">
  <input id="contact" type="email" [formControl]="email">
</ng-ar-input>
```

For TypeScript use, read the projected directive with `component.inputEl()`. It is available after projection and can be undefined when the native input is absent. Native focus, Angular Forms bindings and template selectors use the same API as Angular 18.

## Inputs

| Input | Default | Purpose |
|---|---|---|
| `icon` | writing-hand | Registered built-in SVG icon name |
| `src` | none | URL of a custom SVG |
| `isSrcUrl` | false | Render src instead of a named icon |
| `isIconColorChange` | true | Highlight the SVG when the input receives focus |

Place one native input inside the wrapper; use its own type, name, required, disabled and other native attributes. The wrapper does not implement ControlValueAccessor itself.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-20) for building, testing and release instructions. To run the examples locally, use Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-20/projects/input/LICENSE) included with the package.
