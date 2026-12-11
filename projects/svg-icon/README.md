# Angular SVG Icon

`@ng-ar/svg-icon` — load, cache and render inline SVG icons with customizable styles and accessibility labels.

**[Live demo](https://actionanand.github.io/angular-lib-demo/) · [Source and issues](https://github.com/actionanand/angular-lib-demo)**

## Compatibility

Version 16.0.0 targets Angular 16.2.12 through the end of the 16.2 patch line, with NgModules and partial Ivy. Angular 16 is a historical, unsupported release. The commands below apply after publication.

## Install

```bash
npm install @ng-ar/svg-icon@16.0.0
```

To follow the Angular 16 release line after the tag is available:

```bash
npm install @ng-ar/svg-icon@angular-16
```

Import HttpClientModule and initialize the registry once in the root NgModule:

```typescript
import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { HttpClientModule } from '@angular/common/http';
import { SvgIconModule } from '@ng-ar/svg-icon';

@NgModule({
  imports: [BrowserModule, HttpClientModule, SvgIconModule.forRoot()]
})
export class AppModule {}
```

In feature modules, import SvgIconModule without forRoot().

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

The default SvgHttpLoader uses HttpClient. A custom loader implements SvgLoader.getSvg(url): Observable<string> and can be configured through SvgIconModule.forRoot({ loader: ... }). For example:

```typescript
import { SvgIconModule, SvgLoader } from '@ng-ar/svg-icon';
import { MySvgLoader } from './my-svg-loader';

SvgIconModule.forRoot({
  loader: { provide: SvgLoader, useClass: MySvgLoader }
});
```

For Angular Universal, provide an environment-appropriate loader and test rendering in your own SSR setup. The package does not ship a filesystem loader; avoid bundling Node filesystem APIs into a browser build.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-16) for building, testing and release instructions. To run the examples locally, use Node 18.20.8, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-16/projects/svg-icon/LICENSE) included with the package.
