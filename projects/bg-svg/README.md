# Angular SVG Background

`@ng-ar/bg-svg` — apply an SVG background to a component, section or whole application.

**[Live demo](https://actionanand.github.io/angular-lib-demo/) · [Source and issues](https://github.com/actionanand/angular-lib-demo)**

## Compatibility

Version 22.0.0 targets the Angular 22 major line starting at 22.0.0. It ships standalone partial Ivy declarations. Install commands apply after publication.

## Install

```bash
npm install @ng-ar/bg-svg@22.0.0
```

To follow the Angular 22 release line after the tag is available:

```bash
npm install @ng-ar/bg-svg@angular-22
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { BgSvgComponent } from '@ng-ar/bg-svg';

@Component({
  standalone: true,
  imports: [BgSvgComponent],
  template: `<ng-ar-bg-svg imgPath="assets/bg.svg">Content</ng-ar-bg-svg>`
})
export class ExampleComponent {}
```

The background is CSS-based and requires no HTTP provider.

## Upgrade from Angular 21

Existing programmatic `imgPath` and layout setters remain writable. A later Angular binding update supersedes a programmatic override.

## Upgrade from Angular 18

Replace `BgSvgModule` with direct imports of the standalone declarations used by the consuming feature. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { BgSvgComponent } from '@ng-ar/bg-svg';

@NgModule({ imports: [BgSvgComponent] })
export class FeatureModule {}
```

## Full-page background

```html
<ng-ar-bg-svg imgPath="assets/images/bg.svg">
  <router-outlet></router-outlet>
</ng-ar-bg-svg>
```

Import RouterModule in the consuming NgModule when using router-outlet. The background is applied using CSS; HttpClientModule is not required by this library.

## Section background

```html
<ng-ar-bg-svg imgPath="assets/images/pattern.svg"
  [isMinHeightSet]="false" [isFixed]="false"
  [isRepeat]="true" [isFull]="false">
  <section>
    <h2>Featured content</h2>
    <p>The background follows this section's height.</p>
  </section>
</ng-ar-bg-svg>
```

## Inputs

| Input | Default | CSS behavior |
|---|---|---|
| `imgPath` | required | background-image URL |
| `isRepeat` | false | repeat / no-repeat |
| `isFixed` | true | fixed / scroll |
| `isCentre` | true | center / inherit |
| `isFull` | true | cover / auto |
| `isMinHeightSet` | true | min-height: 100vh / auto |

The component computes background styles on initialization. Dynamic changes to these inputs after initialization are not currently supported. Supply trusted asset URLs; the implementation uses a trusted style value. Background images are decorative, so provide meaningful text and sufficient contrast within projected content.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-22) for building, testing and release instructions. To run the examples locally, use Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-22/projects/bg-svg/LICENSE) included with the package.
