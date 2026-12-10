# Popover

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Popover examples](https://actionanand.github.io/angular-lib-demo/popover).

`@ng-ar/popover` provides anchored floating panels using Angular CDK. It supports click, hover, manual opening, custom positions, shared targets, focus trapping, scroll strategies, and rich projected HTML. Angular Material is optional.

## Install (Angular 15.2)

The Angular 15 service-enabled release is 15.1.1. Until publication, build from source and install the generated tarball in a consumer application.

```bash
npm install @angular/cdk@15.2.2
# After publication:
npm install @ng-ar/popover@15.1.1
```

Use compatible Angular 15.2 framework packages. Include the CDK overlay stylesheet in the application's global styles (Angular Material themes already supply structural overlay styles):

```scss
@import '@angular/cdk/overlay-prebuilt.css';
```

## Module setup

```typescript
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ArPopoverModule } from '@ng-ar/popover';

// Root NgModule imports:
imports: [BrowserAnimationsModule, ArPopoverModule]
```

Import ArPopoverModule in the feature NgModule owning the consuming component. Use NoopAnimationsModule instead of BrowserAnimationsModule when animations are not wanted.

## Click example

```html
<button type="button" [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click">
  Open
</button>
<ng-ar-popover #panel="arPopover" [arPopoverOverlapTrigger]="false">
  <div class="my-panel">Any projected HTML or Angular component</div>
</ng-ar-popover>
```

Style your projected content with background, padding, border and shadow. The library supplies positioning and interaction, not a Material theme. Global CSS can style the overlay panel through a custom class.

## Hover preview

```html
<button [arPopoverTriggerFor]="preview" arPopoverTriggerOn="hover">Preview</button>
<ng-ar-popover #preview="arPopover" [arPopoverEnterDelay]="200"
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

The target can also be declared with `<ng-ar-popover-target>`. CDK may choose fallback positions when space is limited.

## API reference

| Input on panel | Values / default |
| --- | --- |
| `arPopoverPositionX` | before / after (after) |
| `arPopoverPositionY` | above / below (below) |
| `arPopoverTriggerOn` | click / hover / none (hover) |
| `arPopoverScrollStrategy` | noop / close / block / reposition (reposition) |
| `arPopoverEnterDelay`, `arPopoverLeaveDelay` | milliseconds (200 each) |
| `arPopoverOverlapTrigger` | boolean (true) |
| `arPopoverOffsetX`, `arPopoverOffsetY` | pixels (0) |
| `arPopoverArrowOffsetX`, `arPopoverArrowWidth` | pixels (20, 8) |
| `arPopoverArrowColor` | CSS color (rgba(0, 0, 0, 0.12)) |
| `arPopoverCloseOnClick` | boolean (true) |
| `arPopoverDisableAnimation` | boolean (false) |
| `arFocusTrapEnabled`, `arFocusTrapAutoCaptureEnabled` | boolean (true) |
| `class` | panel class names applied to overlay |

The trigger directive `[arPopoverTriggerFor]` accepts the panel reference and optionally `[arPopoverTargetAt]`. Position, trigger event, delays, overlap, offsets, arrow configuration and close-on-click may also be set on the trigger. `[arPopoverBackdropCloseOnClick]` defaults to true for click triggers. Outputs `(opened)` and `(closed)` notify consumers; the panel emits `(close)` when it requests dismissal. Escape dismisses when focus is inside the panel; tab navigation follows the focus-trap setting.

## Service-based popovers (introduced in 15.1.0)

Inject ArPopoverService from @ng-ar/popover. The existing component/trigger API is unchanged.

```typescript
constructor(private popover: ArPopoverService) {}

showText(origin: HTMLElement) {
  const ref = this.popover.open({ origin, content: 'Plain text' });
  ref.afterClosed$.subscribe(event => console.log(event));
}
```

Templates and dynamic components:

```typescript
this.popover.open<{ id: number }, string>({
  origin, content: templateOrComponent, data: { id: 1 }, width: 280
}).afterClosed$.subscribe(event => console.log(event.type, event.data));
```

```html
<ng-template #template let-data="data" let-close="close">
  <p>{{ data.id }}</p>
  <button type="button" (click)="close('saved')">Save</button>
</ng-template>
```

Dynamic components may inject ArPopoverRef and read its data or call close(result). AR_POPOVER_DATA is also available as an injection token. The service renders string content as plain text, not HTML. Options include origin, content, data, width, height, backdropClass, hasBackdrop, closeOnBackdrop, closeOnEscape, panelClass and CDK positions. The returned ref exposes afterClosed$ (one result, then completion) and close(result). Close event types: close, backdropClick, escape, detach. Default backdrop and Escape dismissal are enabled. Focus trapping is enabled.

## Workspace demo and verification

Run `npm ci`, `npm start`, then open `/popover` via the Popover navigation link. The demo consumes the built package through its public scoped entry point, not direct source imports. It covers click menus, hover previews, forms, manual positioning, shared targets, service text, template and dynamic component examples.

```bash
npx ng build popover --configuration production
npx ng test popover --watch=false --browsers=ChromeHeadless
npm pack ./dist/popover --pack-destination dist
```

The workspace build, test and pack scripts include this library. Production uses partial Ivy. The GitHub Pages demo is deployed only from main-github. Local Chrome is not required for compilation and packaging; CI runs browser tests.

After successful tests and a consumer build, publish this package:

```bash
npm publish ./dist/ng-ar-popover-15.1.1.tgz --access public --tag angular-15
npm dist-tag add @ng-ar/popover@15.1.1 latest
```

License: MIT (see LICENSE).
