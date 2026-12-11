# Popover

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Popover examples](https://actionanand.github.io/angular-lib-demo/popover).

`@ng-ar/popover` provides anchored floating panels using Angular CDK. It supports click, hover, manual opening, custom positions, shared targets, focus trapping, scroll strategies, and rich projected HTML. Angular Material is optional.

## Install (Angular 18.2)

Version 18.0.0 targets Angular 18.2.14 through the end of the 18.2 patch line, with standalone declarations, compatibility NgModules and partial Ivy. Angular 18 is a historical, unsupported release. The commands below apply after publication.

```bash
npm install @angular/cdk@18.2.14
npm install @ng-ar/popover@18.0.0
```

To follow the Angular 18 release line after the tag is available:

```bash
npm install @angular/cdk@18.2.14
npm install @ng-ar/popover@angular-18
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArPopover, ArPopoverTrigger } from '@ng-ar/popover';

@Component({
  standalone: true,
  imports: [ArPopover, ArPopoverTrigger],
  template: `<button [arPopoverTriggerFor]="panel">Open</button><ng-ar-popover #panel="arPopover">Content</ng-ar-popover>`
})
export class ExampleComponent {}
```

Configure `provideAnimations()` and include the CDK overlay CSS. Inject `ArPopoverService` for text, template, and component content.

## NgModule compatibility

Import `ArPopoverModule` from `@ng-ar/popover` for the original module-based integration.


Use compatible Angular 18.2 framework packages. Include the CDK overlay stylesheet in the application's global styles (Angular Material themes already supply structural overlay styles):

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

## Matching arrow and panel colors

From 15.1.2, non-overlapping directive-based popovers use a white arrow by default instead of a translucent grey one. To theme a custom panel, set the shared CSS custom property on the actual overlay panel via its class, using global styles:

```html
<ng-ar-popover #panel="arPopover" class="dark-popover"
  [arPopoverOverlapTrigger]="false">
  <div class="my-panel">The arrow and panel share the same color.</div>
</ng-ar-popover>
```

```scss
/* Global stylesheet: the overlay is attached outside the component tree. */
.ng-ar-popover-panel.dark-popover {
  --ar-popover-background: #243b53;
}

.my-panel {
  background: var(--ar-popover-background, #fff);
  color: white;
  padding: 1rem;
  border-radius: 10px;
}
```

The library does not impose a background, border or shadow on projected content. Use the variable on the visible surface yourself; arbitrary projected HTML backgrounds cannot be inferred automatically. Set `arPopoverArrowColor` on the panel or trigger when an explicit independent color is needed. For example, `arPopoverArrowColor="rgba(0, 0, 0, 0.12)"` restores the previous arrow color. Version 15.1.3 refreshes arrow styles when the panel color input changes and when a trigger opens the panel again. Arrow positioning, width and overlap behavior are otherwise unchanged. Service-based popovers do not display this directional arrow.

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
| `arPopoverArrowColor` | CSS color; defaults to `var(--ar-popover-background, #fff)` |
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

For dynamic content, declare a component in a consumer NgModule and inject the reference:

```typescript
import { Component } from '@angular/core';
import { ArPopoverRef } from '@ng-ar/popover';

@Component({
  selector: 'app-profile-panel',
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

Dynamic components can read their injected reference data and call close(result). AR_POPOVER_DATA is also available as an injection token. The service renders string content as plain text, not HTML. Options include origin, content, data, width, height, backdropClass, hasBackdrop, closeOnBackdrop, closeOnEscape, panelClass and CDK positions. The returned ref exposes afterClosed$ (one result, then completion) and close(result). Close event types: close, backdropClick, escape, detach. Default backdrop and Escape dismissal are enabled. Focus trapping is enabled.

## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-18) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-18/projects/popover/LICENSE) included with the package.
