# Angular Library Demo

The Angular 15 release line targets Angular 15.2.10 through the end of the 15.2 patch line. Angular 15 is a historical compatibility release and is out of support. Angular's historical Node.js range is `^14.20.0 || ^16.13.0 || ^18.10.0`. This workspace now requires Node.js `^18.10.0` because its locked Browserslist dependencies require Node.js 18 or newer. Use Node.js 18.20.8 (`.nvmrc`) for workspace development and CI.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)

## Available npm libraries

Nine packages are maintained in this workspace under the `@ng-ar` npm scope. [Browse the npm scope](https://www.npmjs.com/org/ng-ar) or open a package below for its registry versions, installation instructions and API examples.

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) (built from the `main-github` deployment branch).

| npm package | What it does | NgModule usage | Documentation |
| --- | --- | --- | --- |
| [`@ng-ar/svg-icon`](https://www.npmjs.com/package/@ng-ar/svg-icon) | Loads, caches and renders inline SVG icons, with CSS styling, named icons and a configurable registry. | `SvgIconModule.forRoot()`, `<ng-ar-svg-icon>` | [Usage](projects/svg-icon/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/svg-icon?activeTab=versions) |
| [`@ng-ar/md-input`](https://www.npmjs.com/package/@ng-ar/md-input) | Wraps native HTML inputs with Material Icons and focus styling; supports theme classes. | `MdInputModule`, `<ng-ar-md-input>` | [Usage](projects/md-input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/md-input?activeTab=versions) |
| [`@ng-ar/input`](https://www.npmjs.com/package/@ng-ar/input) | Wraps native HTML inputs with built-in or custom SVG icons, optional focus color changes and themes. Depends on svg-icon. | `InputModule`, `<ng-ar-input>` | [Usage](projects/input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/input?activeTab=versions) |
| [`@ng-ar/bg-svg`](https://www.npmjs.com/package/@ng-ar/bg-svg) | Adds an SVG background to a component or entire page, with controls for repeat, position, sizing and fixed scrolling behavior. | `BgSvgModule`, `<ng-ar-bg-svg>` | [Usage](projects/bg-svg/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/bg-svg?activeTab=versions) |
| `@ng-ar/popover` (15.1.1) | CDK-anchored floating panels, triggers and service-based text, template and component rendering. | `ArPopoverModule`, `<ng-ar-popover>` | [Usage and API](projects/popover/README.md) |
| `@ng-ar/dropdown` (15.0.1) | Custom templates, images and rich option content | `ArDropdownModule` | [Usage](projects/dropdown/README.md) |
| `@ng-ar/select` (15.0.1) | Search, virtual scrolling and multi-selection | `ArSelectModule` | [Usage](projects/select/README.md) |
| `@ng-ar/toggle` (15.0.1) | Simple and compound accessible switches | `ArToggleModule` | [Usage](projects/toggle/README.md) |
| `@ng-ar/directives` (15.0.1) | Click outside, focus, ancestor class and pointer tracking | `ArDirectivesModule` | [Usage](projects/directives/README.md) |

Use an exact version or the corresponding major-specific npm distribution tag. Angular 14 packages remain available as `14.0.0` / `angular-14`. The four original libraries are prepared for 15.0.2, Popover for 15.1.1, and Dropdown, Select, Toggle and Directives for 15.0.1. These patch releases add live demo links; publish validated packages before promoting their tags. `latest` follows the newest promoted release and may change.

Install using the Angular 15 tags:

```bash
npm install @ng-ar/svg-icon@angular-15
npm install @ng-ar/md-input@angular-15
npm install @ng-ar/svg-icon@angular-15 @ng-ar/input@angular-15
npm install @ng-ar/bg-svg@angular-15
```

The SVG modules require the HTTP setup in their usage guides. Popover additionally requires Angular CDK and its overlay stylesheet; see its [installation and examples](projects/popover/README.md).

## Install in an Angular 15.2 application

Install the exact release with the following command.

```bash
npm install @ng-ar/svg-icon@15.0.2 @ng-ar/md-input@15.0.2 @ng-ar/input@15.0.2 @ng-ar/bg-svg@15.0.2
```

See the NgModule and template examples for [svg-icon](projects/svg-icon/README.md), [md-input](projects/md-input/README.md), [input](projects/input/README.md), and [bg-svg](projects/bg-svg/README.md).

## Develop and validate

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and headless Chrome tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-15`, then promote all nine verified releases to `latest` while preserving the earlier major-specific tags.

For local builds and tarballs without Chrome, use `npm run build:all && npm run pack:libs`; this skips tests, so obtain passing CI or separate browser test results before release.

The workspace resolves the public scoped names from its production library outputs. The build order is svg-icon, md-input, input, bg-svg, popover, dropdown, select, toggle, directives, then the demo. The four original packages are prepared for 15.0.2, Popover for 15.1.1 and the four new packages for 15.0.1; validation and publication of these patches are pending. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## Library demos

The application imports `ArPopoverModule` from the locally built `@ng-ar/popover` package and enables `BrowserAnimationsModule` and CDK overlay styles. The navigation bar includes Input Libraries (/), Popover Library (/popover), Dropdown Library (/dropdown), Select Library (/select), Toggle Library (/toggle) and Directives Library (/directives). The dropdown page includes shark icons and tractor image cards with buttons; select includes 10,000 options; toggle includes nested compound controls; directives includes pointer templates. Popover includes text, template and dynamic component service examples alongside its existing trigger demos. Each library has a dedicated README. Each package README now links to the live demo. Publish the new patch versions after validation to update their npm pages.

## GitHub Pages deployment

The [Angular Library Demo Web workflow](.github/workflows/angular-lib-web.yml) validates changes targeting `main-github` and deploys on every push to that branch. The demo uses the library source from the deployment commit, not a potentially different npm `latest` version.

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

See the [Angular 15 migration and release steps](documentation/ANGULAR-15-MIGRATION.md) and the [upgrade history](documentation/ANGULAR-UPGRADE-HISTORY.md).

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
