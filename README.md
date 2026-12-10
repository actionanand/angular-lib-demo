# Angular Library Demo

Version 14.0.0 is a historical compatibility release for Angular 14.2.12 through the end of the 14.2 patch line. Angular 14 is no longer officially supported. Angular builds with Node.js `^14.15.0 || ^16.10.0`. Use Node.js 16.20.2 for local development.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)

## Install in an Angular 14.2 application

```bash
npm install @ng-ar/svg-icon@14.0.0 @ng-ar/md-input@14.0.0 @ng-ar/input@14.0.0 @ng-ar/bg-svg@14.0.0
```

See the NgModule and template examples for [svg-icon](projects/svg-icon/README.md), [md-input](projects/md-input/README.md), [input](projects/input/README.md), and [bg-svg](projects/bg-svg/README.md).

## Develop and validate

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and headless Chrome tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-14`.

The workspace resolves the public scoped names from its production library outputs. The build order is svg-icon, md-input, input, bg-svg, then the demo. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## Release

See the [Angular 14 migration and release steps](documentation/ANGULAR-14-MIGRATION.md) and the [upgrade history](documentation/ANGULAR-UPGRADE-HISTORY.md).

### Support Docs

- [Creating libraries - Official](https://angular.io/guide/creating-libraries)
- [The Angular Library Series - Creating a Library with Angular CLI](https://medium.com/angular-in-depth/creating-a-library-in-angular-6-87799552e7e5)
- [Create your Angular Library and linking](https://medium.com/@prajramesh93/create-your-angular-library-f2cf273fd8a5)
- [Material Icons' Symbols](https://fonts.google.com/icons)
- [Material Icons Guide](https://developers.google.com/fonts/docs/material_icons)
- ['angular-svg-icon' repo](https://github.com/czeckd/angular-svg-icon)
- [Angular: Using custom made SVG icons through Angular Material](https://dev.to/elasticrash/using-custom-made-svg-icons-through-the-angular-material-library-2pif)
- [Material Icon - custom icons](https://material.angular.io/components/icon/examples)
- [Free Svg Repo](https://www.svgrepo.com/)
- [Hex Color To CSS Filter Converter](https://isotropic.co/tool/hex-color-to-css-filter/)
- [Free svg background - heazy](https://app.heazy.studio/)
- [Free svg background - haikei](https://app.haikei.app/)
