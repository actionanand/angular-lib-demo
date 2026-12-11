# Angular 18 modernization

The Angular 17 demo used an application NgModule and a routing NgModule. Its root module imported all nine library modules eagerly. The Angular 18 demo calls `bootstrapApplication` with an `ApplicationConfig` that supplies the router, HTTP client and browser animations. The root imports only router directives and the outlet.

## Standalone entry points and providers

Each public library module imports and exports its standalone declarations. Existing scoped imports, selectors, public outputs, queries, configuration types and ControlValueAccessor tokens still apply. Standalone consumers import the declarations from the same package entry points. The SVG and Material input wrappers each need their own exported `InputRefDirective` in the projecting component's imports.

`provideSvgIcons()` and `SvgIconModule.forRoot()` share the same registry provider factory and loader configuration. Standalone apps configure HTTP separately. The demo scopes the SVG provider to the lazy input route. `InputModule` still configures HTTP and the icon registry for compatibility. Popover and Select use CDK independently. The Popover service attaches a standalone component through CDK and retains its dialog injector, close observable, and data token.

## Templates and projection

The official Angular template migration converted eligible legacy conditionals, loops, and the Popover content switch to built-in blocks. Dropdown reports empty collections using `@empty`, keeps duplicate-value rows separately identifiable, and retains click focus and keyboard behavior. Select continues to use `*cdkVirtualFor` and its viewport. Template outlets, component outlets, portals, content projection, and the two locally scoped Dropdown option template references remain in use because they handle dynamic or projected content.

## Reactive state and change detection

| Area | Modernization |
| --- | --- |
| Input and Material input | Projected input directives store focus in private signals. Their existing boolean properties still take synchronous reads and writes. |
| Background SVG | Signals track the URL and layout flags. Computed values update the style and layout when inputs change. Public style overrides remain assignable. |
| Dropdown | Signals track value, panel visibility and active index. An occurrence key travels with each row, so duplicate values remain separate through reordering. The component reads consumer-owned lists during checking to continue reflecting in-place edits. |
| Select | Signals track value, query, filtered collection, active index and panel visibility. A computed viewport height depends only on item count and sizing. Filtering stays at the explicit refresh boundary so an unrelated view update does not repeat the search. |
| Toggle and Directives | Toggle uses private signals behind its boolean value and disabled properties. Pointer tracking updates the existing position property and emits the existing event synchronously. |
| Popover and demo | Popover trigger visibility uses a private signal. The demo uses signals for the input mode and directive controls, and `inject()` for private provider lookups. The Popover demo binds its close subscription to `DestroyRef` through `takeUntilDestroyed()` and disposes an open service overlay if its route is destroyed. |

The existing CVA write and change callbacks remain synchronous. The Popover arrow still updates through its existing positioning and portal change-detection path. There are no reactive effects. HTTP, shared SVG loading, CDK events, public close events, and hover timing retain RxJS or their existing cleanup mechanisms. Constructor and decorator-based input, output and query contracts remain available.

The root demo shell uses OnPush, and the existing Popover panel remains OnPush. Projected controls and options retain their existing change-detection strategy where consumers may mutate passed data or supply dynamic templates.

## Source audit

| Source | Standalone components | Standalone directives | Standalone pipes | NgModules | `@if` | `@for` | `@switch` | `@empty` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Libraries | 13 | 9 | 0 | 9 public wrappers | 7 | 1 | 1 | 1 |
| Demo | 8 | 0 | 0 | 0 | 3 | 1 | 0 | 0 |

The source audit found zero remaining `*ngIf`, `*ngFor`, or legacy NgSwitch structures, one `*cdkVirtualFor`, and six lazy page entries. Route splitting handles the loading boundaries, so essential content and controls render without additional `@defer` boundaries.

## Lazy page boundaries

The demo has six lazy entry points. Four library examples each have a separate component file so opening one route does not eagerly import the other examples. Popover has its own lazy page. The default route lazily loads its route configuration, SVG providers and input examples together. All Pages URLs and the `/angular-lib-demo/` base href carry forward.

The official Angular CLI application-builder migration moved the demo to `@angular-devkit/build-angular:application`. It emits the static site in `dist/ngx-testing-app/browser`. The library and Karma builders retain their existing targets. The development server returned the app shell for a direct request to `/select`. The Pages workflow already selects the browser subdirectory and creates an SPA fallback from its `index.html`.

## Production bundle measurements

| Measurement | Angular 17 | Angular 18 |
| --- | ---: | ---: |
| Initial JavaScript | 578.93 kB | 381.08 kB |
| Initial CSS | 4.51 kB | 4.62 kB |
| Initial total | 583.44 kB | 385.70 kB |
| Estimated initial transfer | 145.42 kB | 107.15 kB |
| Initial plus listed lazy chunks | 583.44 kB | 594.59 kB |

The initial bundle fell by 197.74 kB (33.9%) and is under the existing 500 kB warning budget. Total listed JavaScript and CSS increased by 11.15 kB. The files are downloaded on different routes, and this total excludes static assets.

| Lazy output | Raw size | Estimated transfer |
| --- | ---: | ---: |
| Home route | 47.37 kB | 12.97 kB |
| Popover route | 35.36 kB | 8.73 kB |
| Dropdown route | 11.88 kB | 3.85 kB |
| Select route | 11.45 kB | 3.58 kB |
| Toggle route | 7.42 kB | 2.10 kB |
| Directives route | 6.96 kB | 2.16 kB |
| Two shared lazy chunks combined | 88.45 kB | 20.11 kB |

Select rendered 12 option rows out of 10,000 on both viewport sizes, before and after modernization on Angular 18. Browser automation measured three input-to-visible-result samples. Desktop samples were 17, 11 and 9 ms before modernization and 20, 14 and 12 ms after. Mobile samples were 16, 11 and 10 ms before and 24, 17 and 17 ms after. These small samples include browser automation overhead and do not establish a filtering speedup.
