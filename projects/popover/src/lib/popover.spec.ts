import { Component, EventEmitter, viewChild, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ArPopoverTrigger } from './popover-trigger';
import { ArPopover } from './popover';

@Component({
    template: `<button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click" [arPopoverBackdropCloseOnClick]="backdropClose()" #trigger="arPopoverTrigger"
    (opened)="opened = opened + 1" (closed)="closed = closed + 1">Open</button>
    <button [arPopoverTriggerFor]="panel" [arPopoverShowArrow]="triggerArrow()"
      #second="arPopoverTrigger">Second</button>
    <ng-ar-popover #panel="arPopover" arPopoverSurface (close)="panelClosed = panelClosed + 1" [arPopoverOverlapTrigger]="overlap()"
      [arPopoverShowArrow]="panelArrow()" [arPopoverArrowWidth]="width()" [arPopoverArrowColor]="arrowColor()">
      <button class="panel-action">Action</button>
    </ng-ar-popover>`,
    imports: [ArPopover, ArPopoverTrigger]
})
class HostComponent {
  private readonly triggerQuery = viewChild.required<ArPopoverTrigger>('trigger');
  get trigger(): ArPopoverTrigger { return this.triggerQuery(); }
  private readonly panelQuery = viewChild.required<ArPopover>('panel');
  get panel(): ArPopover { return this.panelQuery(); }
  private readonly secondQuery = viewChild.required<ArPopoverTrigger>('second');
  get second(): ArPopoverTrigger { return this.secondQuery(); }
  readonly backdropClose = signal(true);
  readonly panelArrow = signal(true);
  readonly triggerArrow = signal<boolean | undefined>(false);
  readonly overlap = signal(false);
  readonly width = signal(8);
  readonly arrowColor = signal('var(--ar-popover-background, #fff)');
  opened = 0;
  closed = 0;
  panelClosed = 0;
}

describe('Popover', () => {
  let fixture: ComponentFixture<HostComponent>;
  let overlay: OverlayContainer;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ArPopover, ArPopoverTrigger, HostComponent] }).compileComponents();
    overlay = TestBed.inject(OverlayContainer);
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });
  it('opens and closes from the trigger API and emits events', async () => {
    const host = fixture.componentInstance;
    host.trigger.openPopover();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.trigger.popoverOpen).toBe(true);
    expect(overlay.getContainerElement().querySelector('.panel-action')).not.toBeNull();
    expect(host.opened).toBe(1);
    host.trigger.closePopover();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.trigger.popoverOpen).toBe(false);
    expect(host.closed).toBe(1);
  });
  it('uses the shared surface color and preserves explicit arrow overrides', async () => {
    const host = fixture.componentInstance;
    const panelFixture = TestBed.createComponent(ArPopover);
    expect(panelFixture.componentInstance.arrowColor).toBe('var(--ar-popover-background, #fff)');
    panelFixture.destroy();

    // CDK may choose a fallback position after attaching the portal.
    // Flush positioning, then render the classes and styles together.
    const render = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const assertArrow = (expected: string) => {
      const surface = overlay.getContainerElement().querySelector('.ng-ar-popover-panel') as HTMLElement;
      expect(surface).not.toBeNull();
      const arrow = surface.querySelector('ng-ar-popover-arrow');
      const contour = arrow?.querySelector('polyline') as SVGPolylineElement;
      expect(contour).not.toBeNull();
      expect(['top', 'bottom']).toContain(arrow?.getAttribute('data-edge') ?? '');
      expect(getComputedStyle(contour).fill).toBe(expected);
      expect(getComputedStyle(contour).stroke).toBe(getComputedStyle(surface.querySelector('.ng-ar-popover-face')!).borderTopColor);
      expect(contour.tagName.toLowerCase()).toBe('polyline');
      return surface;
    };

    host.trigger.openPopover();
    await render();
    const surface = assertArrow('rgb(255, 255, 255)');
    surface.style.setProperty('--ar-popover-background', '#243b53');
    assertArrow('rgb(36, 59, 83)');

    // A bound color change must update an already-open portal.
    host.arrowColor.set('#b45309');
    await render();
    assertArrow('rgb(180, 83, 9)');

    host.trigger.closePopover();
    await render();
    host.trigger.openPopover();
    await render();
    assertArrow('rgb(180, 83, 9)');

    // A trigger-level override must also be respected when reopening.
    host.trigger.closePopover();
    await render();
    host.trigger.arrowColor = '#185a43';
    host.trigger.openPopover();
    await render();
    assertArrow('rgb(24, 90, 67)');
    host.trigger.closePopover();
    await render();
  });
  it('updates a focused, open panel and removes arrow geometry', async () => {
    const host = fixture.componentInstance;
    const render = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    const arrow = () => overlay.getContainerElement().querySelector('ng-ar-popover-arrow');
    host.trigger.openPopover();
    await render();
    const action = overlay.getContainerElement().querySelector<HTMLButtonElement>('.panel-action')!;
    action.focus();
    expect(arrow()).not.toBeNull();
    host.panelArrow.set(false);
    await render();
    expect(arrow()).toBeNull();
    expect(overlay.getContainerElement().querySelector('[data-arrow-edge]')).toBeNull();
    expect(document.activeElement).toBe(action);
    expect(host.opened).toBe(1);
    expect(host.closed).toBe(0);
    host.panelArrow.set(true);
    await render();
    expect(arrow()).not.toBeNull();
    host.width.set(0);
    await render();
    expect(arrow()).toBeNull();
  });

  it('uses the active trigger override without changing the shared panel default', async () => {
    const host = fixture.componentInstance;
    const render = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    const arrow = () => overlay.getContainerElement().querySelector('ng-ar-popover-arrow');
    host.second.openPopover();
    await render();
    expect(arrow()).toBeNull();
    expect(host.panel.showArrow).toBe(true);
    host.triggerArrow.set(true);
    host.panelArrow.set(false);
    await render();
    expect(arrow()).not.toBeNull();
    host.trigger.openPopover();
    await render();
    expect(host.second.popoverOpen).toBe(false);
    expect(arrow()).toBeNull();
    host.panelArrow.set(true);
    await render();
    expect(arrow()).not.toBeNull();
    host.trigger.closePopover();
    host.triggerArrow.set(undefined);
    await render();
    host.second.openPopover();
    await render();
    expect(arrow()).not.toBeNull();
    host.second.closePopover();
    host.overlap.set(true);
    host.triggerArrow.set(true);
    await render();
    host.second.openPopover();
    await render();
    expect(arrow()).toBeNull();
  });

  it('closes when panel content is clicked', async () => {
    const host = fixture.componentInstance;
    host.trigger.openPopover();
    fixture.detectChanges();
    await fixture.whenStable();
    (overlay.getContainerElement().querySelector('.panel-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.trigger.popoverOpen).toBe(false);
  });
});

describe('Popover with zoneless scheduling', () => {
  it('renders an imperative overlay open and close without manually refreshing the fixture', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const host = fixture.componentInstance;
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();

    host.trigger.openPopover();
    await fixture.whenStable();
    expect(overlay.querySelector('.panel-action')).not.toBeNull();
    expect(overlay.querySelector('ng-ar-popover-arrow')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('button').getAttribute('aria-expanded')).toBe('true');

    host.trigger.closePopover();
    await fixture.whenStable();
    expect(overlay.querySelector('.panel-action')).toBeNull();
    expect(fixture.nativeElement.querySelector('button').getAttribute('aria-expanded')).toBe('false');
  });
});


it('retains all panel binding aliases, synchronous setters and the close stream', async () => {
  const fixture = TestBed.createComponent(ArPopover);
  const component = fixture.componentInstance;
  const bindings = {
    arPopoverPositionX: 'before', arPopoverPositionY: 'above', arPopoverOverlapTrigger: false,
    arPopoverShowArrow: 'false', arPopoverArrowOffsetX: 14, arPopoverArrowWidth: 9,
    arPopoverArrowColor: '#123456', class: 'theme-one',
  };
  for (const [alias, value] of Object.entries(bindings)) fixture.componentRef.setInput(alias, value);
  await fixture.whenStable();
  expect([component.positionX, component.positionY, component.overlapTrigger, component.showArrow,
    component.arrowOffsetX, component.arrowWidth, component.arrowColor, component.classList])
    .toEqual(['before', 'above', false, false, 14, 9, '#123456', 'theme-one']);
  fixture.componentRef.setInput('classList', 'theme-two');
  await fixture.whenStable();
  expect(component.classList).toBe('theme-two');
  component.positionY = 'below';
  component.showArrow = true;
  expect(component.visibleArrowEdge).toBe('top');
  let templateEvents = 0;
  let imperativeEvents = 0;
  let completed = false;
  component.closeOutput.subscribe(() => templateEvents++);
  component.close.subscribe({ next: () => imperativeEvents++, complete: () => completed = true });
  component.close.emit();
  expect([templateEvents, imperativeEvents]).toEqual([1, 1]);
  fixture.destroy();
  expect(imperativeEvents).toBe(2);
  expect(completed).toBe(true);
});


it('preserves trigger bindings and synchronous programmatic overrides', async () => {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const { trigger, second, panel, backdropClose, triggerArrow } = fixture.componentInstance;
  expect(trigger.popover).toBe(panel);
  trigger.popover = panel;
  expect(trigger.popover).toBe(panel);
  backdropClose.set(false);
  triggerArrow.set(true);
  await fixture.whenStable();
  expect(trigger.backdropCloseOnClick).toBe(false);
  expect(second.showArrow).toBe(true);
  trigger.backdropCloseOnClick = true;
  second.showArrow = undefined;
  expect(trigger.backdropCloseOnClick).toBe(true);
  expect(second.showArrow).toBeUndefined();
});

it('reconnects template and trigger close handling when the public emitter is replaced', async () => {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const host = fixture.componentInstance;
  const panel = host.panel;
  const original = panel.close;
  const replacement = new EventEmitter<void>();
  const latest = new EventEmitter<void>();
  let completed = false;
  let latestEvents = 0;

  panel.close = replacement;
  panel.close = replacement;
  expect(original.observed).toBe(false);
  expect(replacement.observed).toBe(true);
  host.trigger.openPopover();
  await fixture.whenStable();
  original.emit();
  expect(host.trigger.popoverOpen).toBe(true);
  replacement.emit();
  await fixture.whenStable();
  expect(host.trigger.popoverOpen).toBe(false);
  expect(host.panelClosed).toBe(1);

  panel.close = latest;
  expect(replacement.observed).toBe(false);
  latest.subscribe({ next: () => latestEvents++, complete: () => completed = true });
  replacement.emit();
  latest.emit();
  expect(host.panelClosed).toBe(2);
  fixture.destroy();
  expect(latestEvents).toBe(2);
  expect(completed).toBe(true);
  expect(latest.observed).toBe(false);

  const afterDestroy = new EventEmitter<void>();
  panel.close = afterDestroy;
  expect(afterDestroy.observed).toBe(false);
});

it('drops queued close notifications from a disconnected asynchronous emitter', async () => {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const host = fixture.componentInstance;
  const panel = host.panel;
  const asynchronous = TestBed.runInInjectionContext(() => new EventEmitter<void>(true));
  const temporary = new EventEmitter<void>();
  panel.close = asynchronous;
  asynchronous.emit();
  panel.close = temporary;
  panel.close = asynchronous;
  await fixture.whenStable();
  expect(host.panelClosed).toBe(0);
  expect(temporary.observed).toBe(false);

  asynchronous.emit();
  await fixture.whenStable();
  expect(host.panelClosed).toBe(1);
  fixture.destroy();
  expect(asynchronous.observed).toBe(false);
});
