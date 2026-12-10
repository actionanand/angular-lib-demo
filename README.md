# Angular Library Demo

Version 14.0.0 is a historical compatibility release for Angular 14.2.12 through the end of the 14.2 patch line. Angular 14 is no longer officially supported. Angular builds with Node.js `^14.15.0 || ^16.10.0`. Use Node.js 16.20.2 for local development.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)

## Available npm libraries

All four packages are maintained in this workspace under the `@ng-ar` npm scope. [Browse the npm scope](https://www.npmjs.com/org/ng-ar) or open a package below for its registry versions, installation instructions and API examples.

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) (built from the `main-github` deployment branch).

| npm package | What it does | Angular 14 usage | Documentation |
| --- | --- | --- | --- |
| [`@ng-ar/svg-icon`](https://www.npmjs.com/package/@ng-ar/svg-icon) | Loads, caches and renders inline SVG icons, with CSS styling, named icons and a configurable registry. | `SvgIconModule.forRoot()`, `<ng-ar-svg-icon>` | [Usage](projects/svg-icon/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/svg-icon?activeTab=versions) |
| [`@ng-ar/md-input`](https://www.npmjs.com/package/@ng-ar/md-input) | Wraps native HTML inputs with Material Icons and focus styling; supports theme classes. | `MdInputModule`, `<ng-ar-md-input>` | [Usage](projects/md-input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/md-input?activeTab=versions) |
| [`@ng-ar/input`](https://www.npmjs.com/package/@ng-ar/input) | Wraps native HTML inputs with built-in or custom SVG icons, optional focus color changes and themes. Depends on svg-icon. | `InputModule`, `<ng-ar-input>` | [Usage](projects/input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/input?activeTab=versions) |
| [`@ng-ar/bg-svg`](https://www.npmjs.com/package/@ng-ar/bg-svg) | Adds an SVG background to a component or entire page, with controls for repeat, position, sizing and fixed scrolling behavior. | `BgSvgModule`, `<ng-ar-bg-svg>` | [Usage](projects/bg-svg/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/bg-svg?activeTab=versions) |

For Angular 14, each package has release version `14.0.0` and the `angular-14` distribution tag. Use a major-specific tag or exact version if your application must stay on Angular 14; `latest` follows the newest promoted release and may change.

```bash
npm install @ng-ar/svg-icon@angular-14
npm install @ng-ar/md-input@angular-14
npm install @ng-ar/svg-icon@angular-14 @ng-ar/input@angular-14
npm install @ng-ar/bg-svg@angular-14
```

The Angular 14 SVG modules need the HTTP setup described in their usage guides. For a complete demo, install all four packages as shown below.

## Install in an Angular 14.2 application

```bash
npm install @ng-ar/svg-icon@14.0.0 @ng-ar/md-input@14.0.0 @ng-ar/input@14.0.0 @ng-ar/bg-svg@14.0.0
```

See the NgModule and template examples for [svg-icon](projects/svg-icon/README.md), [md-input](projects/md-input/README.md), [input](projects/input/README.md), and [bg-svg](projects/bg-svg/README.md).

## Develop and validate

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and headless Chrome tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-14`.

The workspace resolves the public scoped names from its production library outputs. The build order is svg-icon, md-input, input, bg-svg, then the demo. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## GitHub Pages deployment

The [Angular Library Demo Web workflow](.github/workflows/angular-lib-web.yml) validates changes targeting `main-github` and deploys on every push to that branch. The demo uses the library source from the deployment commit, not a potentially different npm `latest` version.

1. In GitHub **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
2. In **Settings → Environments → github-pages**, allow the `main-github` branch.
3. Create `main-github` from the validated upgrade branch for the first deployment, or fast-forward the existing branch after review:

```bash
# First deployment only, if main-github does not exist:
git switch upgrade/angular-14
git pull --ff-only origin upgrade/angular-14
git switch -c main-github
git push -u origin main-github

# Subsequent deployments (replace the upgrade branch as needed):
git switch main-github
git pull --ff-only origin main-github
git merge --ff-only upgrade/angular-14
git push origin main-github
```

GitHub Pages uses GitHub Actions as its publishing source, with `main-github` allowed in the `github-pages` environment. Only pushes to `main-github` deploy; manual runs on historical branches can validate without deploying. The workflow selects Chrome on the hosted runner, so local Chrome is not required.

The workflow uses the branch's `.nvmrc`, installs locked dependencies with `npm ci`, builds all libraries and the demo, runs headless unit tests, checks the publish output and uploads only the static demo to GitHub Pages. It supports the current browser builder output and the newer application builder's browser subdirectory. Keep `.nvmrc` and the build/test scripts compatible when migrating to later Angular versions.

The production URL is https://actionanand.github.io/angular-lib-demo/ and the base href is `/angular-lib-demo/`. Pull requests validate but do not deploy. Manual workflow runs can deploy only from `main-github` with the deploy input enabled. The workflow does not publish npm packages or require an npm token. It uses the built-in GitHub token and Pages deployment permissions, not a generated `gh-pages` branch.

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
