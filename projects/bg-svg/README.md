# Angular Background Svg

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/).

This library help us to set background image for the component. You can wrap this(as top element) with any component's html element to give background effect to that component or wrap around `<router-outlet></router-outlet>` to get the same background to all the pages.

# Installation

This is how to install the components:

```bash
npm install @ng-ar/bg-svg@15.0.2
```

or 

```bash
yarn add @ng-ar/bg-svg@15.0.2
```

> Version 15.0.2 targets Angular 15.2.10 through the end of the 15.2 patch line. Angular 15 is a historical compatibility release and is out of support. Angular's historical Node.js range is `^14.20.0 || ^16.13.0 || ^18.10.0`. This workspace now requires Node.js `^18.10.0` because its locked Browserslist dependencies require Node.js 18 or newer. Use Node.js 18.20.8 (`.nvmrc`) for workspace development and CI.

And on your application module:

```ts
import { HttpClientModule } from '@angular/common/http';
import { BgSvgModule } from '@ng-ar/bg-svg';

@NgModule({
  declarations: [ ...],
  imports: [
    BrowserModule,
    ....,
    HttpClientModule,
    BgSvgModule
],
})
export class AppModule { }
```

- To make this work, your angular app should have `HttpClientModule` included in `AppModule`.

Usage in `html` view as below:

```html
<ng-ar-bg-svg imgPath="assets/images/bg.svg">
  ... top level html element
</ng-ar-bg-svg>
```

```html
<ng-ar-bg-svg imgPath="assets/images/bg.svg">
  <router-outlet></router-outlet>
</ng-ar-bg-svg>
```
or
```html
<ng-ar-bg-svg imgPath="assets/images/bg.svg" [isMinHeightSet]="false">
  <div>
    ...all the html logics for a certain component
  </div>
</ng-ar-bg-svg>
```

- The library receives a prop named `imgPath` that identifies svg image location. This prop is mandatory.
- Apart from this, we have 5 other optional props with boolean values.
- `isRepeat` is for whether to repeat the svg or not. Default value is `false`.
- `isFixed` is to determine whether svg is fixed or not (scrollable). Default value is `true`.
- `isCentre` is to determine whether svg is at centre or not (inherit). Default value is `true`.
- `isFull` is to determine whether svg is covering the whole screen or not (auto). Default value is `true`.
- `isMinHeightSet` is whether to set the view height to 100vh or not. Dafault value is `true`. If you apply `ng-ar-bg-svg ` tag to certain part of html (say header or some div block), I recommend to set this as false, as setting false will take the particular block's space only(not 100% view height).

## Workspace development and releases

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and headless Chrome tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-15`; after verifying the published package, promote its release to `latest` while retaining the earlier major-specific tags.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)
