# Popover

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Popover examples](https://actionanand.github.io/angular-lib-demo/popover).

`@ng-ar/popover` provides anchored floating panels using Angular CDK. It supports click, hover, manual opening, custom positions, shared targets, focus trapping, scroll strategies, and rich projected HTML. Angular Material is optional.

## Install (Angular 22)

Version 22.0.0 targets the Angular 22 major line starting at 22.0.0. It ships standalone partial Ivy declarations. Install commands apply after publication.

```bash
npm install @angular/cdk@22.0.0
npm install @ng-ar/popover@22.0.0
```

To follow the Angular 22 release line after the tag is available:

```bash
npm install @angular/cdk@22.0.0
npm install @ng-ar/popover@angular-22
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArPopover, ArPopoverTrigger } from '@ng-ar/popover';

@Component({
  standalone: true,
  imports: [ArPopover, ArPopoverTrigger],
  template: `
    <button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click">Open</button>
    <ng-ar-popover #panel="arPopover" arPopoverSurface [arPopoverOverlapTrigger]="false">
      <div style="padding: 1rem">Content</div>
    </ng-ar-popover>
  `
})
export class ExampleComponent {}
```

Include the CDK overlay CSS from the setup below. Inject `ArPopoverService` for text, template, and component content. Panel motion uses native CSS with Angular’s entry and exit bindings.

## Upgrade from Angular 21

Read the surface setting with `popover.surface()` in TypeScript. Trigger `opened` and `closed` support `.subscribe()` and auto-cleanup. The panel `close` stream and the service `afterClosed# Popover

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Popover examples](https://actionanand.github.io/angular-lib-demo/popover).

`@ng-ar/popover` provides anchored floating panels using Angular CDK. It supports click, hover, manual opening, custom positions, shared targets, focus trapping, scroll strategies, and rich projected HTML. Angular Material is optional.

## Install (Angular 22)

Version 22.0.0 targets the Angular 22 major line starting at 22.0.0. It ships standalone partial Ivy declarations. Install commands apply after publication.

```bash
npm install @angular/cdk@22.0.0
npm install @ng-ar/popover@22.0.0
```

To follow the Angular 22 release line after the tag is available:

```bash
npm install @angular/cdk@22.0.0
npm install @ng-ar/popover@angular-22
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArPopover, ArPopoverTrigger } from '@ng-ar/popover';

@Component({
  standalone: true,
  imports: [ArPopover, ArPopoverTrigger],
  template: `
    <button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click">Open</button>
    <ng-ar-popover #panel="arPopover" arPopoverSurface [arPopoverOverlapTrigger]="false">
      <div style="padding: 1rem">Content</div>
    </ng-ar-popover>
  `
})
export class ExampleComponent {}
```

Include the CDK overlay CSS from the setup below. Inject `ArPopoverService` for text, template, and component content. Panel motion uses native CSS with Angular’s entry and exit bindings.

 continue to support RxJS operators.

## Upgrade from Angular 18

Replace `ArPopoverModule` with direct imports of the standalone declarations used by the consuming feature. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { ArPopover, ArPopoverTrigger, ArPopoverTarget } from '@ng-ar/popover';

@NgModule({ imports: [ArPopover, ArPopoverTrigger, ArPopoverTarget] })
export class FeatureModule {}
```

Include the CDK overlay stylesheet in the global styles. Angular 22 applications use zoneless change detection by default. Zone.js applications can load the polyfill and configure `provideZoneChangeDetection()` at bootstrap.

```scss
@import '@angular/cdk/overlay-prebuilt.css';
```

## Upgrade from Angular 19

Popover no longer needs `@angular/animations` or animation providers. Remove those dependencies if Popover was their only consumer. The legacy `transformPopover` export and unused `_onAnimationStateChange` field were removed. Use native CSS keyframes for custom motion. `arPopoverDisableAnimation` remains available, and the panel honors `prefers-reduced-motion`.

## Arrows and surface styling

A non-overlapping panel displays an arrow by default. Overlap defaults to true and suppresses the arrow. The active trigger's explicit value takes precedence over the panel setting. An unconfigured trigger inherits the panel's value. Arrow visibility can change while the overlay is open.

```html
<button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click">Open</button>
<button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click"
        [arPopoverShowArrow]="false">Open without arrow</button>

<ng-ar-popover #panel="arPopover" arPopoverSurface [arPopoverOverlapTrigger]="false">
  <div class="panel-body">A bordered panel with the default arrow.</div>
</ng-ar-popover>
```

Use `[arPopoverShowArrow]="false"` on the panel to hide its arrow for all inheriting triggers. An explicit `[arPopoverShowArrow]="true"` on a trigger can enable it for that trigger when overlap is false. For a live toggle, bind a component boolean. Allow interactions inside the panel with `[arPopoverCloseOnClick]="false"`.

```html
<button [arPopoverTriggerFor]="themed" arPopoverTriggerOn="click">Customize</button>
<ng-ar-popover #themed="arPopover" arPopoverSurface class="dark-popover"
    [arPopoverOverlapTrigger]="false" [arPopoverCloseOnClick]="false"
    [arPopoverShowArrow]="showArrow" [arPopoverArrowWidth]="12"
    [arPopoverArrowOffsetX]="32">
  <label class="panel-body">
    <input type="checkbox" [checked]="showArrow" (change)="showArrow = !showArrow">
    Show arrow
  </label>
</ng-ar-popover>
```

Initialize `showArrow = true` in the consuming component. Set the variables in a **global stylesheet** on the rendered overlay class. The panel and its arrow use these values as a single contour with a shared shadow.

```scss
.ng-ar-popover-panel.dark-popover {
  --ar-popover-background: #243b53;
  --ar-popover-border-color: #486581;
  --ar-popover-border-width: 2px;
  --ar-popover-border-radius: 12px;
  --ar-popover-shadow: drop-shadow(0 6px 14px #102a4355);
  color: white;
}

.panel-body { display: block; padding: 1rem; }
```

| CSS property | Default |
| --- | --- |
| `--ar-popover-background` | `#fff` |
| `--ar-popover-border-color` | `#d2e3d9` |
| `--ar-popover-border-width` | `1px` |
| `--ar-popover-border-radius` | `10px` |
| `--ar-popover-shadow` | `drop-shadow(0 6px 12px #0002)`; use `none` to disable |

Enable `arPopoverSurface` and leave background, border and shadow to the shared surface to obtain a continuous contour. Apply spacing and layout to the projected content. Existing panels without this input retain their own surface styles. For those panels the arrow still uses `--ar-popover-background` with a white fallback. Arbitrary styles on a projected element are independent of the arrow. `arPopoverArrowColor="#fef3c7"` overrides the shared arrow fill, including on an open panel. The arrow outline still follows the surface border when the reusable surface is enabled.

Arrow width is the triangle half-width and the arrow height, in pixels. Use zero to remove it. The arrow center offset is measured from the resolved horizontal alignment edge and is constrained by available panel width and rounded corners.

## Hover preview

```html
<button [arPopoverTriggerFor]="preview" arPopoverTriggerOn="hover">Preview</button>
<ng-ar-popover #preview="arPopover" [arPopoverEnterDelay]="200"
  arPopoverSurface [arPopoverOverlapTrigger]="false"
  [arPopoverLeaveDelay]="300" [arFocusTrapEnabled]="false"
  [arFocusTrapAutoCaptureEnabled]="false">
  Preview details
</ng-ar-popover>
```

Prefer click or a keyboard-operated trigger for interactive content. Hover is the component default; set click explicitly for menus and forms.

## Forms and manual controls

```html
<button [arPopoverTriggerFor]="form" arPopoverTriggerOn="none"
  #trigger="arPopoverTrigger" (click)="trigger.togglePopover()">Edit</button>
<ng-ar-popover #form="arPopover" [arPopoverCloseOnClick]="false"
  [arPopoverOverlapTrigger]="false">
  <label>Value <input type="text"></label>
  <button type="button" (click)="trigger.closePopover()">Done</button>
</ng-ar-popover>
```

In TypeScript, import ArPopoverTrigger and declare `@ViewChild(ArPopoverTrigger) trigger!: ArPopoverTrigger;` to access `openPopover()`, `closePopover()`, `togglePopover()`, `destroyPopover()`, `focus()`, and the `popoverOpen` state. Use destroyPopover for final teardown. Bind `[disabled]` on native buttons to disable user interaction.

## Position and shared anchor

```html
<div arPopoverTarget #anchor="arPopoverTarget">
  <button [arPopoverTriggerFor]="panel" [arPopoverTargetAt]="anchor"
    arPopoverTriggerOn="click">Open at container</button>
</div>
<ng-ar-popover #panel="arPopover" arPopoverPositionX="before"
  arPopoverPositionY="above" [arPopoverOverlapTrigger]="false"
  [arPopoverOffsetY]="8">Anchored content</ng-ar-popover>
```

The target can also be declared with `<ng-ar-popover-target>`. CDK may choose fallback positions when space is limited. Before and after control horizontal alignment. Above and below control vertical placement. The arrow follows the resolved edge. X and Y target offsets are pixel translations used by the overlay strategy, with Y mirrored for the opposite vertical fallback.

## API reference

| Input on panel | Values / default |
| --- | --- |
| `arPopoverPositionX` | before / after (after) |
| `arPopoverPositionY` | above / below (below) |
| `arPopoverTriggerOn` | click / hover / none (hover) |
| `arPopoverScrollStrategy` | noop / close / block / reposition (reposition) |
| `arPopoverEnterDelay`, `arPopoverLeaveDelay` | milliseconds (200 each) |
| `arPopoverOverlapTrigger` | boolean (true) |
| `arPopoverShowArrow` | boolean (true); overlap suppresses the arrow |
| `arPopoverSurface` | boolean (false); enable the shared background, border and shadow |
| `arPopoverOffsetX`, `arPopoverOffsetY` | pixels (0) |
| `arPopoverArrowOffsetX`, `arPopoverArrowWidth` | pixels (20, 8) |
| `arPopoverArrowColor` | CSS color; defaults to `var(--ar-popover-background, #fff)` |
| `arPopoverCloseOnClick` | boolean (true) |
| `arPopoverDisableAnimation` | boolean (false) |
| `arFocusTrapEnabled`, `arFocusTrapAutoCaptureEnabled` | boolean (true) |
| `class` | panel class names applied to overlay |
| `classList` | deprecated alias for panel classes |

| Declaration | Selector | Template export |
| --- | --- | --- |
| `ArPopover` | `ng-ar-popover` | `arPopover` |
| `ArPopoverTrigger` | `[arPopoverTriggerFor]` | `arPopoverTrigger` |
| `ArPopoverTarget` | `[arPopoverTarget]` or `ng-ar-popover-target` | `arPopoverTarget` |

The trigger takes a panel via `arPopoverTriggerFor` and an optional target via `arPopoverTargetAt`. It also supports the panel's position, trigger event, delays, overlap, target offsets, arrow width, arrow offset, arrow color, arrow visibility and close-on-click inputs. Trigger options are unspecified by default and use panel settings. `arPopoverBackdropCloseOnClick` defaults to true for click triggers. Arrow visibility is scoped to the active trigger. Change it through either bound input while open.

The trigger emits `opened` and `closed`. The panel emits `close` to request dismissal. Trigger methods include `openPopover()`, `closePopover()`, `togglePopover()`, `destroyPopover()` and `focus()`. The `popoverOpen` getter reflects state. The exported trigger also exposes `popoverOpened` and `popoverClosed` streams. Use `destroyPopover()` for teardown.

Click triggers work with keyboard-activated buttons. The trigger exposes `aria-haspopup` and `aria-expanded`. Escape dismisses the overlay when focus is inside the panel. Focus trapping and auto capture are independently configurable. Supply descriptive trigger and content labels and prefer click or manual triggers for interactive content. The focus trap restores focus on teardown when it captured focus.

## Service-based popovers (introduced in 15.1.0)

Inject `ArPopoverService` from `@ng-ar/popover`. The built-in surface includes an arrow by default. It follows CDK's resolved top, bottom, left or right edge. The default positions try below, above, after and before. A custom position that overlaps the anchor without a facing edge suppresses the arrow. Use `panelClass` to apply the same surface variables to the rendered service overlay.

```typescript
constructor(private popover: ArPopoverService) {}

showText(origin: HTMLElement) {
  const ref = this.popover.open({ origin, content: 'Plain text' });
  ref.afterClosed$.subscribe(event => console.log(event));
}

showWithoutArrow(origin: HTMLElement) {
  this.popover.open({ origin, content: 'Plain text', showArrow: false });
}
```

Templates and dynamic components (pass an actual TemplateRef or component type as content):

```typescript
this.popover.open<{ id: number }, string>({
  origin, content: template, data: { id: 1 }, width: 280
}).afterClosed$.subscribe(event => console.log(event.type, event.data));
```

```html
<ng-template #template let-data="data" let-close="close">
  <p>{{ data?.id }}</p>
  <button type="button" (click)="close('saved')">Save</button>
</ng-template>
```

Use a standalone component or a component declared in your NgModule for dynamic content.

```typescript
import { Component } from '@angular/core';
import { ArPopoverRef } from '@ng-ar/popover';

@Component({
  selector: 'app-profile-panel',
  standalone: true,
  template: '<p>User: {{ ref.data?.id }}</p><button type="button" (click)="ref.close(\'saved\')">Save</button>'
})
export class ProfilePanelComponent {
  constructor(public ref: ArPopoverRef<{ id: number }, string>) {}
}
```

```typescript
this.popover.open<{ id: number }, string>({
  origin, content: ProfilePanelComponent, data: { id: 1 }
}).afterClosed$.subscribe(event => console.log(event.data));
```

Dynamic components can inject the typed reference or the `AR_POPOVER_DATA` token. String content renders as plain text. Template content receives `$implicit`, `data` and `close(result)`.

| Service option | Default or behavior |
| --- | --- |
| `origin`, `content` | Required HTMLElement and string, TemplateRef or component type |
| `data` | Optional consumer data |
| `width`, `height` | Optional CSS size or numeric pixels on the CDK overlay |
| `hasBackdrop`, `closeOnBackdrop`, `closeOnEscape` | True |
| `backdropClass` | `cdk-overlay-transparent-backdrop` |
| `panelClass` | Optional class or array of classes on the overlay pane |
| `positions` | Optional ordered CDK connection pairs, including their offsets |
| `showArrow` | True; set false to omit the arrow |

The service traps focus and repositions on scroll. The reference exposes `overlay`, `content`, `data`, `close(result)` and `afterClosed$`. Close disposes the overlay and its subscriptions. The stream emits one event then completes. The event type is `close`, `backdropClick`, `escape` or `detach`. An explicit close may include the result in `data`.

## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-22) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-22/projects/popover/LICENSE) included with the package.
