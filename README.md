# Angular Library Demo

All nine libraries target Angular 17.3.12 through the end of the 17.3 patch line. Angular 17 is an unsupported historical milestone. Angular accepted Node.js `^18.13.0 || ^20.9.0` and TypeScript `>=5.2 <5.5`. This workspace uses Node.js 18.20.8 and TypeScript 5.4.5.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)
- [Angular 16 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-16)
- [Angular 17 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-17)

## npm libraries

Nine packages are maintained in this workspace under the `@ng-ar` npm scope. [Browse the npm scope](https://www.npmjs.com/org/ng-ar) or open a package below for its registry versions, installation instructions and API examples.

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) (built from the `main-github` deployment branch).

| npm package | What it does | NgModule usage | Documentation |
| --- | --- | --- | --- |
| [`@ng-ar/svg-icon`](https://www.npmjs.com/package/@ng-ar/svg-icon) | Loads, caches and renders inline SVG icons, with CSS styling, named icons and a configurable registry. | `SvgIconModule.forRoot()`, `<ng-ar-svg-icon>` | [Usage](projects/svg-icon/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/svg-icon?activeTab=versions) |
| [`@ng-ar/md-input`](https://www.npmjs.com/package/@ng-ar/md-input) | Wraps native HTML inputs with Material Icons and focus styling; supports theme classes. | `MdInputModule`, `<ng-ar-md-input>` | [Usage](projects/md-input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/md-input?activeTab=versions) |
| [`@ng-ar/input`](https://www.npmjs.com/package/@ng-ar/input) | Wraps native HTML inputs with built-in or custom SVG icons, optional focus color changes and themes. Depends on svg-icon. | `InputModule`, `<ng-ar-input>` | [Usage](projects/input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/input?activeTab=versions) |
| [`@ng-ar/bg-svg`](https://www.npmjs.com/package/@ng-ar/bg-svg) | Adds an SVG background to a component or entire page, with controls for repeat, position, sizing and fixed scrolling behavior. | `BgSvgModule`, `<ng-ar-bg-svg>` | [Usage](projects/bg-svg/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/bg-svg?activeTab=versions) |
| `@ng-ar/popover` | CDK-anchored floating panels, triggers and service-based text, template and component rendering. | `ArPopoverModule`, `<ng-ar-popover>` | [Usage and API](projects/popover/README.md) |
| `@ng-ar/dropdown` | Custom templates, images and rich option content | `ArDropdownModule` | [Usage](projects/dropdown/README.md) |
| `@ng-ar/select` | Search, virtual scrolling and multi-selection | `ArSelectModule` | [Usage](projects/select/README.md) |
| `@ng-ar/toggle` | Simple and compound accessible switches | `ArToggleModule` | [Usage](projects/toggle/README.md) |
| `@ng-ar/directives` | Click outside, focus, ancestor class and pointer tracking | `ArDirectivesModule` | [Usage](projects/directives/README.md) |

All nine packages are prepared for version 17.0.0. After publication, install the exact versions or use the Angular 17 distribution tag. The published Angular 14, 15 and 16 release lines remain available through their major-specific tags.

```bash
npm install @ng-ar/svg-icon@17.0.0 @ng-ar/md-input@17.0.0 @ng-ar/input@17.0.0 @ng-ar/bg-svg@17.0.0 @ng-ar/popover@17.0.0 @ng-ar/dropdown@17.0.0 @ng-ar/select@17.0.0 @ng-ar/toggle@17.0.0 @ng-ar/directives@17.0.0
```

```bash
npm install @ng-ar/svg-icon@angular-17 @ng-ar/md-input@angular-17 @ng-ar/input@angular-17 @ng-ar/bg-svg@angular-17 @ng-ar/popover@angular-17 @ng-ar/dropdown@angular-17 @ng-ar/select@angular-17 @ng-ar/toggle@angular-17 @ng-ar/directives@angular-17
```

Popover and Select require Angular CDK 17.3.10 and its overlay stylesheet. See their READMEs for setup.

## Develop and validate

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and headless Chrome tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-17`, then promote all nine verified releases to `latest` while preserving the earlier major-specific tags.

For local builds and tarballs without Chrome, use `npm run build:all && npm run pack:libs`; this skips tests, so obtain passing CI or separate browser test results before release.

The workspace resolves the public scoped names from its production library outputs. The build order is svg-icon, md-input, input, bg-svg, popover, dropdown, select, toggle, directives, then the demo. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## Library demos

The application imports `ArPopoverModule` from the locally built `@ng-ar/popover` package and enables `BrowserAnimationsModule` and CDK overlay styles. The navigation bar includes Input Libraries (/), Popover Library (/popover), Dropdown Library (/dropdown), Select Library (/select), Toggle Library (/toggle) and Directives Library (/directives). The dropdown page includes shark icons and tractor image cards with buttons; select includes 10,000 options; toggle includes nested compound controls; directives includes pointer templates. Popover includes text, template and dynamic component service examples alongside its existing trigger demos. Each library has a dedicated README. Each package README now links to the live demo.

## GitHub Pages deployment

The [Angular Library Demo Web workflow](.github/workflows/angular-lib-web.yml) validates pushes to `upgrade/angular-17`, `upgrade/angular-16` and `main-github` and deploys from `main-github`. The demo uses the library source from the deployment commit, not a potentially different npm `latest` version.

1. In GitHub **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
2. In **Settings → Environments → github-pages → Deployment branches and tags**, select **Selected branches and tags** and add a **Branch** rule for `main-github`. Do not restrict the deployment to `gh-pages`. The previous deployment failed because GitHub only allowed the legacy `gh-pages` branch.
3. Create `main-github` from the validated upgrade branch for the first deployment, or fast-forward the existing branch after review:

```bash
# First deployment only, if main-github does not exist:
git switch upgrade/angular-15
git pull --ff-only origin upgrade/angular-15
git switch -c main-github
git push -u origin main-github

# Subsequent deployments (replace the upgrade branch as needed):
git switch main-github
git pull --ff-only origin main-github
git merge --ff-only upgrade/angular-15
git push origin main-github
```

The workflow checks the Pages publishing source before compiling on deployment runs. The `github-pages` environment must also permit `main-github`; these repository settings require administrator access and cannot be changed by this workflow. Chrome is selected from the GitHub-hosted runner for unit tests, so Chrome is not required on a developer's WSL2 machine to deploy. The workflow uses the branch's `.nvmrc`, installs locked dependencies with `npm ci`, builds all nine libraries and the demo, runs headless unit tests, checks the publish output and uploads only the static demo to GitHub Pages. It supports the current browser builder output and the newer application builder's browser subdirectory. Keep `.nvmrc` and the build/test scripts compatible when migrating to later Angular versions.

The production URL is https://actionanand.github.io/angular-lib-demo/ and the base href is `/angular-lib-demo/`. Pull requests validate but do not deploy. Manual workflow runs can deploy only from `main-github` with the deploy input enabled. The workflow does not publish npm packages or require an npm token. It uses the built-in GitHub token and Pages deployment permissions, not a generated `gh-pages` branch.

## Release

See the [Angular 17 migration and release steps](documentation/ANGULAR-17-MIGRATION.md) and the [upgrade history](documentation/ANGULAR-UPGRADE-HISTORY.md).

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
