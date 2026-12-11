# Popover arrow improvements

## Implementation

- Branch `fix/popover-arrow-contour` starts from Angular 18 baseline `722df6a272d4a2f1c36c2e1258b4a50bd51e07c6`. The implementation is in commit `465dab00cb771edc55c047ea323c30d68849eb17`.
- The original CSS triangle and the demo card painted independently. The card drew a closed rectangular border and its own shadow across the triangle's base. Its arrow color could match the card while still leaving a visible seam.
- The shared arrow draws a filled SVG polyline and applies the border stroke to its two exposed sides. The matching fill covers the panel border at the join. A single CSS drop-shadow applies to the combined silhouette. The center offset is constrained by the edge length, arrow width and corner space.
- Enable the surface with `arPopoverSurface`. Keep projected layout and padding in the content. Set the following variables on the rendered overlay class in global CSS. Service overlays enable the same surface by default.

| CSS property | Default |
| --- | --- |
| `--ar-popover-background` | `#fff` |
| `--ar-popover-border-color` | `#d2e3d9` |
| `--ar-popover-border-width` | `1px` |
| `--ar-popover-border-radius` | `10px` |
| `--ar-popover-shadow` | `drop-shadow(0 6px 12px #0002)` |

The panel's `arPopoverShowArrow` defaults to true. An explicitly configured active trigger overrides it for that opening. An unset trigger inherits the current panel value. With `arPopoverOverlapTrigger` enabled, the directive hides the arrow regardless of either setting. Hiding the arrow or setting its width to zero removes its element and layout spacing. Open overlays remeasure on a live visibility change while keeping portal and keyboard focus. The original arrow half-width, horizontal offset, target offsets and explicit fill remain available.

The directive places the arrow along the resolved above or below edge and aligns it using the resolved horizontal CDK connection. The service offers `ArPopoverOptions.showArrow` with a true default. It follows any of the four resolved facing edges, retains CDK offsets and moves overflow handling into the scrollable content. The service releases position subscriptions on close and detach.

Legacy projected content keeps ownership of its own decoration unless the surface is enabled. The default legacy arrow fill remains `var(--ar-popover-background, #fff)`. The continuous contour uses the library surface with a shared fill. Independently decorated projected content and explicit contrasting or translucent fills can show a visible join.

## Documentation and file audit

The package README covers installation, Angular peers, standalone and NgModule setup, animation and CDK styles, selectors and template exports, supported panel and trigger inputs and defaults, outputs, trigger controls, shared anchors, positioning and fallback, delays, backdrop, scroll strategies, focus and accessibility, surface variables, dynamic arrow configuration and service options, content types, results and teardown. The root README and changelog record Popover 18.1.0. All eight other package versions, the peer ranges and the package license retain their prior values.

- Root `README.md` and `CHANGELOG.md`.
- `projects/popover/README.md` and `projects/popover/package.json`.
- Under `projects/popover/src/lib/`, `popover.ts`, `popover.html`, `popover.scss`, `popover-interfaces.ts`, `popover-trigger.ts`, `popover-service.ts`, `popover-service.scss`, `popover-arrow.ts`, `popover-arrow.scss`, `popover.spec.ts` and `popover-service.spec.ts`.
- Under `projects/ngx-testing-app/src/`, `styles.scss` and the HTML, SCSS and TypeScript files in `app/pages/popover-demo/`.
- This report.

## Validation

`npm ci` succeeded with Node 22.24.0. npm reported deprecation and audit findings for the locked dependencies. The production build compiled all nine libraries and the demo. After the final Popover changes, the Popover and demo production builds were repeated before packing.

`npm run test:built` exited successfully with 35 passing tests across all ten ChromeHeadless suites. The final Popover source was retested separately with eight passing tests. Karma reported Chrome shutdown warnings after several suites.

A separate Angular 18.2.14 application installed the final npm archive, verified its installed bundle hash and built against public standalone and NgModule imports. Both entry points passed Chrome checks for default and hidden arrows, live toggling with focus preservation, an explicit 5 px target offset, inherited and overridden trigger settings, surface colors, legacy fill, text, template and dynamic component service content. The NgModule entry point also tested a module-declared service content component.

Desktop and mobile demo captures cover 1440×1000 and 390×844. The before captures use the pre-change demo output saved before rebuilding. Manual close-ups were captured before and after at 100% and at emulated 125%, 150% and 200% page zoom, using matching device scale factors and reduced logical viewports. Visual review of the Manual, click, service text, and themed panels confirmed the plain and themed contours share a continuous outline and the hidden state has no arrow. The automated Chrome checks exercised hover, persistent input, shared anchors, active trigger overrides, service examples, live toggling, vertical and horizontal fallback, resize and scroll repositioning.

Screenshots are in `C:/Users/meeta/AppData/Local/Temp/popover-arrow-validation/screenshots/` outside the Git checkout. Start with `manual-before-desktop.png`, `manual-after-desktop.png`, `manual-after-mobile.png`, `manual-after-zoom-200.png`, `themed-visible-desktop.png` and `themed-hidden-desktop.png`. The installed-package fixture captured all four service contours as `service-edge-top.png`, `service-edge-bottom.png`, `service-edge-left.png` and `service-edge-right.png`. Visual review confirmed that the solid border meets the arrow on each edge. The zoom checks emulate layout and pixel density in Chrome. They do not use browser-toolbar zoom. Visual verification used Chrome.

## Archive

`dist/ng-ar-popover-18.1.0.tgz` contains 29 files and is 88,093 bytes compressed. It contains the package manifest, public declarations and exports, standalone declarations, compatibility NgModule, partial Ivy bundles, README and MIT license. The Angular peers remain `~18.2.14`, and RxJS remains `^7.4.0`. The only direct dependency is `tslib`.

SHA-256 `d70f588af445a8e8cfac9506c470497437f4dab9b36f556bd373d672c1041649`.

## Manual Git and npm release

Push the feature branch from the checkout when ready for review.

```bash
git switch fix/popover-arrow-contour
git push -u origin fix/popover-arrow-contour
```

From the repository root in WSL2, publish the verified archive under `angular-18`. Verify the registry shows that tag at 18.1.0 before promoting the same version to `latest`.

```bash
sha256sum ./dist/ng-ar-popover-18.1.0.tgz
npm dist-tag ls @ng-ar/popover
npm publish ./dist/ng-ar-popover-18.1.0.tgz --access public --tag angular-18
npm view @ng-ar/popover@angular-18 version --prefer-online
npm dist-tag add @ng-ar/popover@18.1.0 latest
npm dist-tag ls @ng-ar/popover
```
