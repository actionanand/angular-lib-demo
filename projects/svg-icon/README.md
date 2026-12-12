# Angular SVG Icon

`@ng-ar/svg-icon` — load, cache and render inline SVG icons with customizable styles and accessibility labels.

**[Live demo](https://actionanand.github.io/angular-lib-demo/) · [Source and issues](https://github.com/actionanand/angular-lib-demo)**

## Compatibility

Version 22.0.0 targets the Angular 22 major line starting at 22.0.0. It ships standalone partial Ivy declarations. Install commands apply after publication.

## Install

```bash
npm install @ng-ar/svg-icon@22.0.0
```

To follow the Angular 22 release line after the tag is available:

```bash
npm install @ng-ar/svg-icon@angular-22
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { SvgIconComponent } from '@ng-ar/svg-icon';

@Component({
  standalone: true,
  imports: [SvgIconComponent],
  template: `<ng-ar-svg-icon src="assets/icon.svg"></ng-ar-svg-icon>`
})
export class ExampleComponent {}
```

Configure `provideHttpClient()` and `provideSvgIcons()` in the application providers.

```ts
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideSvgIcons } from '@ng-ar/svg-icon';

export const appConfig: ApplicationConfig = {
  providers: [provideHttpClient(), provideSvgIcons()]
};
```

## Upgrade from Angular 21

Use `icon.src()` and the other signal getters for TypeScript reads. Update inputs through a template binding or Angular’s `ComponentRef.setInput()`. The mutable `svgStyle` compatibility setter and the explicit registry provider remain available.

## Upgrade from Angular 18

Replace `SvgIconModule` with direct imports of the standalone declarations used by the consuming feature. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { SvgIconComponent } from '@ng-ar/svg-icon';

@NgModule({ imports: [SvgIconComponent] })
export class FeatureModule {}
```

Configure `provideHttpClient()` and `provideSvgIcons()` once per application or route injector. Both helpers may be put in the root NgModule’s `providers`. To preserve class-based HTTP interceptors, pass `withInterceptorsFromDi()` to `provideHttpClient` when configuring the application client. Route-scoped SVG providers can reuse the application HTTP client.

## Render an icon

```html
<ng-ar-svg-icon src="assets/images/mail.svg"
  [svgStyle]="{'width.px': 24, 'height.px': 24, fill: 'currentColor'}"
  svgAriaLabel="Mail">
</ng-ar-svg-icon>
```

SVG files should be served from an accessible asset path or a trusted, CORS-enabled URL. Give the SVG an appropriate viewBox and dimensions or CSS sizing. The library inserts SVG markup into the DOM; only load or register SVG content you trust.

## Named icons and registry

```typescript
import { SvgIconRegistryService } from '@ng-ar/svg-icon';

// Inside a component:
constructor(private icons: SvgIconRegistryService) {
  this.icons.addSvg('square',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
}
```

```html
<ng-ar-svg-icon name="square"
  [svgStyle]="{'width.px': 24, 'height.px': 24}">
</ng-ar-svg-icon>
```

| Registry method | Behavior |
|---|---|
| `addSvg(name, data)` | Register trusted SVG markup if the key is new |
| `loadSvg(url, name?)` | Load and cache an SVG; subscribe to the returned Observable |
| `getSvgByName(name)` | Retrieve a registered or loading icon; errors for unknown names |
| `unloadSvg(key)` | Remove a cached SVG by URL or name |

```typescript
this.icons.loadSvg('assets/images/mail.svg', 'mail')?.subscribe();
this.icons.unloadSvg('mail');
```

Use the named icon after registration or loading completes. When name is supplied, it takes precedence over src.

## Component inputs

| Input | Default / purpose |
|---|---|
| `src` | SVG URL |
| `name` | Registry key |
| `svgStyle` | Style map; supports unit suffixes such as width.px |
| `stretch` | false; true sets preserveAspectRatio to none |
| `class` | Host classes |
| `applyClass` | false; also copies host classes to the SVG when true |
| `svgClass` | Classes applied directly to the SVG |
| `viewBox` | Explicit viewBox or auto to derive from numeric width/height attributes |
| `svgAriaLabel` | Accessible label; empty string hides decorative SVG from assistive technology |

The component clones the cached SVG for each instance. An existing SVG aria-label is preserved when no override is provided; otherwise decorative icons are hidden from assistive technology.

## Custom loading and server rendering

The default SvgHttpLoader uses HttpClient. A custom loader implements SvgLoader.getSvg(url): Observable<string> and can be configured through `provideSvgIcons({ loader: ... })`. For example:

```typescript
import { SvgIconModule, SvgLoader } from '@ng-ar/svg-icon';
import { MySvgLoader } from './my-svg-loader';

provideSvgIcons({
  loader: { provide: SvgLoader, useClass: MySvgLoader }
});
```

For Angular Universal, provide an environment-appropriate loader and test rendering in your own SSR setup. The package does not ship a filesystem loader; avoid bundling Node filesystem APIs into a browser build.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-22) for building, testing and release instructions. To run the examples locally, use Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-22/projects/svg-icon/LICENSE) included with the package.
