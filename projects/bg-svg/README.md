# Angular SVG Background

`@ng-ar/bg-svg` — apply an SVG background to a component, section or whole application.

**[Live demo](https://actionanand.github.io/angular-lib-demo/) · [Source and issues](https://github.com/actionanand/angular-lib-demo)**

## Compatibility

Version 16.0.0 targets Angular 16.2.12 through the end of the 16.2 patch line, with NgModules and partial Ivy. Angular 16 is a historical, unsupported release. The commands below apply after publication.

## Install

```bash
npm install @ng-ar/bg-svg@16.0.0
```

To follow the Angular 16 release line after the tag is available:

```bash
npm install @ng-ar/bg-svg@angular-16
```

```typescript
import { NgModule } from '@angular/core';
import { BgSvgModule } from '@ng-ar/bg-svg';

@NgModule({ imports: [BgSvgModule] })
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

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-16) for building, testing and release instructions. To run the examples locally, use Node 18.20.8, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-16/projects/bg-svg/LICENSE) included with the package.
