# Angular Library Demo

The libraries target Angular 22 from 22.0.0. The demo uses Angular 22’s default zoneless and OnPush behavior. Workspace builds support the official Node.js 22, 24 and 26 lines, with Node 24 LTS pinned in `.nvmrc`.

- [Angular 13 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-13)
- [Angular 14 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-14)
- [Angular 15 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-15)
- [Angular 16 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-16)
- [Angular 17 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-17)
- [Angular 18 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-18)
- [Angular 19 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-19)
- [Angular 20 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-20)
- [Angular 21 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-21)
- [Angular 22 source](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-22)

## npm libraries

Thirteen libraries are maintained under the [`@ng-ar` npm scope](https://www.npmjs.com/org/ng-ar): four Backup UI Suite packages and nine UI/utility packages. Each has its own README with installation, dependencies and usage examples.

### Backup UI Suite (22.3.6 candidate)

Both Capacitor Android bridges use published AR Dropbox Sync 1.6.3. The native engine reconciles missing or stale scheduled work, improves network eligibility recovery and notification completion, and leaves backup execution with WorkManager. The suite includes the 22.3.5 candidate fixes. The Angular libraries support zoneless and Zone.js hosts.

| Package | Documentation | Purpose |
| --- | --- | --- |
| [`@ng-ar/backup-ui`](https://www.npmjs.com/package/@ng-ar/backup-ui) | [Complete README](projects/backup-ui/README.md) | Combined backup/restore panels, host integration, configuration, defaults, localization and themes |
| [`@ng-ar/backup-core`](https://www.npmjs.com/package/@ng-ar/backup-core) | [Complete README](projects/backup-core/README.md) | Shared adapter, backup format, password policy and authorization contracts |
| [`@ng-ar/manual-backup`](https://www.npmjs.com/package/@ng-ar/manual-backup) | [Complete README](projects/manual-backup/README.md) | Manual encrypted backups, restore, native files and biometric reset |
| [`@ng-ar/dropbox-sync`](https://www.npmjs.com/package/@ng-ar/dropbox-sync) | [Complete README](projects/dropbox-sync/README.md) | Browser and Capacitor Dropbox sync, scheduling, encrypted backups and restore |

For a combined consumer with its required Angular, Capacitor and Lucide peers already installed:

```sh
npm install @ng-ar/backup-ui@22.3.6
```

The three engine packages resolve transitively at the same version. See the [Backup UI README](projects/backup-ui/README.md) for peer versions, standalone imports and native plugin configuration, and the [22.3.6 migration guide](documentation/BACKUP-UI-SUITE-22.3.6-MIGRATION.md) for the password, recovery and progress updates.

**Live demos:** [Backup & Restore](https://actionanand.github.io/angular-lib-demo/backup-restore) · [Dropbox Sync](https://actionanand.github.io/angular-lib-demo/dropbox-sync)

**npm README display:** The four published 22.3.0 archives contain their complete root-level `README.md` files, and their SHA-256 checksums match the [release manifest](documentation/BACKUP-UI-SUITE-SHA256SUMS). If npmjs.com shows a missing README, use the direct GitHub README links above while the registry display issue is investigated. See [npm/cli#9405](https://github.com/npm/cli/issues/9405) for a related staged-publishing problem.

### UI and utility libraries

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) (built from the `main-github` deployment branch).

| npm package | What it does | Standalone usage | Documentation |
| --- | --- | --- | --- |
| [`@ng-ar/svg-icon`](https://www.npmjs.com/package/@ng-ar/svg-icon) | Loads, caches and renders inline SVG icons, with CSS styling, named icons and a configurable registry. | `SvgIconComponent`, `<ng-ar-svg-icon>` | [Usage](projects/svg-icon/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/svg-icon?activeTab=versions) |
| [`@ng-ar/md-input`](https://www.npmjs.com/package/@ng-ar/md-input) | Wraps native HTML inputs with Material Icons and focus styling; supports theme classes. | `MdInputComponent`, `<ng-ar-md-input>` | [Usage](projects/md-input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/md-input?activeTab=versions) |
| [`@ng-ar/input`](https://www.npmjs.com/package/@ng-ar/input) | Wraps native HTML inputs with built-in or custom SVG icons, optional focus color changes and themes. Depends on svg-icon. | `InputComponent`, `<ng-ar-input>` | [Usage](projects/input/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/input?activeTab=versions) |
| [`@ng-ar/bg-svg`](https://www.npmjs.com/package/@ng-ar/bg-svg) | Adds an SVG background to a component or entire page, with controls for repeat, position, sizing and fixed scrolling behavior. | `BgSvgComponent`, `<ng-ar-bg-svg>` | [Usage](projects/bg-svg/README.md) · [Versions](https://www.npmjs.com/package/@ng-ar/bg-svg?activeTab=versions) |
| `@ng-ar/popover` | CDK-anchored floating panels, triggers and service-based text, template and component rendering. | `ArPopover`, `<ng-ar-popover>` | [Usage and API](projects/popover/README.md) |
| `@ng-ar/dropdown` | Custom templates, images and rich option content | `ArDropdownComponent` | [Usage](projects/dropdown/README.md) |
| `@ng-ar/select` | Search, virtual scrolling and multi-selection | `ArSelectComponent` | [Usage](projects/select/README.md) |
| `@ng-ar/toggle` | Simple and compound accessible switches | `ArToggleComponent` | [Usage](projects/toggle/README.md) |
| `@ng-ar/directives` | Click outside, focus, ancestor class and pointer tracking | `ArClickOutsideDirective` | [Usage](projects/directives/README.md) |

All nine packages have a published 22.0.0 release. The follow-up prepares 22.0.1 for SVG Icon, Popover, Dropdown, Select and Toggle. The exact-version command below applies once the patches are published. Historical versions remain available on their major-specific tags.

```bash
npm install @ng-ar/svg-icon@22.0.1 @ng-ar/md-input@22.0.0 @ng-ar/input@22.0.0 @ng-ar/bg-svg@22.0.0 @ng-ar/popover@22.0.1 @ng-ar/dropdown@22.0.1 @ng-ar/select@22.0.1 @ng-ar/toggle@22.0.1 @ng-ar/directives@22.0.0
```

```bash
npm install @ng-ar/svg-icon@angular-22 @ng-ar/md-input@angular-22 @ng-ar/input@angular-22 @ng-ar/bg-svg@angular-22 @ng-ar/popover@angular-22 @ng-ar/dropdown@angular-22 @ng-ar/select@angular-22 @ng-ar/toggle@angular-22 @ng-ar/directives@angular-22
```

Popover and Select require Angular CDK 22 and its overlay stylesheet. See their READMEs for setup.

## Upgrade from Angular 21

Use Angular 22 with TypeScript 6.0. The library READMEs cover signal inputs, outputs and Signal Forms. `npm run pack:libs` builds the publishable artifacts with Angular 22.0.0 in a temporary workspace. See the [migration report](documentation/ANGULAR-22-MIGRATION.md) and the [signal and patch release audit](documentation/ANGULAR-22-SIGNAL-FOLLOWUP.md).

## Upgrade from Angular 20

The demo uses default zoneless change detection. Zone.js consumers can supply `provideZoneChangeDetection()` and their application polyfill. Run the browser tests with `npx playwright install chromium` followed by `npm run validate`. To use an installed Chromium or Chrome executable, set `CHROME_BIN`. See the [migration report](documentation/ANGULAR-21-MIGRATION.md).

## Upgrade from Angular 19

Update to the Angular 20.3 framework and CDK 20.2 patch lines. To use zoneless change detection in your Angular 20 application, configure `provideZonelessChangeDetection()` and remove the app’s Zone.js polyfill. Popover uses native CSS, so standalone and NgModule apps can drop legacy animation providers when their other components do not use them. See the [migration report](documentation/ANGULAR-20-MIGRATION.md).

## Upgrade from Angular 18

Import the standalone declarations in place of the previous library NgModules. For example, replace `ArDropdownModule` with `ArDropdownComponent` in the owning component or NgModule imports. Set up `provideHttpClient()` and `provideSvgIcons()` for SVG Icon and Input at the application root or their owning route. See the [migration guide](documentation/ANGULAR-19-MIGRATION.md) and the [public API inventory](documentation/ANGULAR-19-MODERNIZATION.md).

## Develop and validate

From the workspace root, run `npm ci`, then `npm start` to build the libraries and serve the demo. Run `npm run validate` for production builds and Vitest browser tests, or `npm run release:prepare` to also pack the libraries into `dist/`. Build and publish svg-icon before input. Publish validated tarballs with `--access public --tag angular-22`, then promote each verified release to `latest` while preserving the earlier major-specific tags.

For the 22.0.1 patch set, run `npm run validate` followed by `npm run pack:libs -- svg-icon popover dropdown select toggle`. The [release audit](documentation/ANGULAR-22-SIGNAL-FOLLOWUP.md) lists the five checksums.

For local builds and tarballs without Chrome, use `npm run build:all && npm run pack:libs`; this skips tests, so obtain passing CI or separate browser test results before release.

The workspace resolves the public scoped names from its production library outputs. The build order is svg-icon, md-input, input, bg-svg, popover, dropdown, select, toggle, directives, backup-core, dropbox-sync, manual-backup, backup-ui, then the demo. The production demo uses the GitHub Pages base href `/angular-lib-demo/`.

## Library demos

The standalone demo loads each route on demand and imports public standalone declarations from the locally built libraries. It configures zoneless change detection and CDK overlay styles. Popover uses native CSS motion. The navigation bar includes Input Libraries (/), Popover Library (/popover), Dropdown Library (/dropdown), Select Library (/select), Toggle Library (/toggle) and Directives Library (/directives). The dropdown page includes shark icons and tractor image cards with buttons; select includes 10,000 options; toggle includes nested compound controls; directives includes pointer templates. Popover includes text, template and dynamic component service examples alongside its existing trigger demos. Each library has a dedicated README. Each package README now links to the live demo.

## GitHub Pages deployment

The [Angular Library Demo Web workflow](.github/workflows/angular-lib-web.yml) validates pushes to `upgrade/angular-22`, `upgrade/angular-21`, `upgrade/angular-20`, `upgrade/angular-19`, `upgrade/angular-18`, `upgrade/angular-17`, `upgrade/angular-16` and `main-github` and deploys from `main-github`. The demo uses the library source from the deployment commit, not a potentially different npm `latest` version.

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

The workflow checks the Pages publishing source before compiling on deployment runs. The `github-pages` environment must also permit `main-github`; these repository settings require administrator access and cannot be changed by this workflow. CI installs Chromium through Playwright for the Vitest browser suites. The workflow uses the branch's `.nvmrc`, installs locked dependencies with `npm ci`, builds all thirteen libraries and the demo, runs headless unit tests, checks the publish output and uploads only the static demo to GitHub Pages. It supports the current browser builder output and the newer application builder's browser subdirectory. Keep `.nvmrc` and the build/test scripts compatible when migrating to later Angular versions.

The production URL is https://actionanand.github.io/angular-lib-demo/ and the base href is `/angular-lib-demo/`. Pull requests validate but do not deploy. Manual workflow runs can deploy only from `main-github` with the deploy input enabled. The workflow does not publish npm packages or require an npm token. It uses the built-in GitHub token and Pages deployment permissions, not a generated `gh-pages` branch.

## Release

### Backup Suite publication checks

Publish the dependency packages before Backup UI (`backup-core`, `dropbox-sync`, `manual-backup`, `backup-ui`). Preserve one matching suite version. Verify each packed `package/README.md` and its archive checksum before publishing, and verify the packages downloaded back from npm against the committed checksum manifest. Also check the **public registry README metadata** and the rendered npm package page separately; a correct archive does not prove the website has indexed its README.

```bash
# After the minimum-version build/pack:
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
node scripts/verify-backup-readmes.mjs dist > dist/SHA256SUMS.backup-suite
(cd dist && sha256sum -c SHA256SUMS.backup-suite)

# After direct publication and latest-tag promotion (use the exact published archives):
node scripts/verify-backup-readmes.mjs dist --registry
```

The packed-backup-suite CI job also checks all four exact README files and
provides the `backup-suite-release-packages` artifact, containing the matching
tarballs and SHA256SUMS. See the [22.3.6 release guide](documentation/BACKUP-UI-SUITE-22.3.6-RELEASE.md)
for publication and public README verification.

Check all four npm Readme tabs after publication. If the archive is correct but the registry or npm website is missing its README, report the metadata/indexing discrepancy to [npm Support](https://www.npmjs.com/support). Do not unpublish an otherwise valid version or attempt to overwrite its immutable archive. Prefer a normal direct publish for a future coordinated patch when the account's publishing policy permits it; verify the public metadata and rendered page before marking the release complete.

See the [Angular 18 migration and release steps](documentation/ANGULAR-18-MIGRATION.md), [modernization details](documentation/ANGULAR-18-MODERNIZATION.md) and the [upgrade history](documentation/ANGULAR-UPGRADE-HISTORY.md).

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
