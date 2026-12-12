import { Component, ViewChild, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ArPopoverTrigger } from './popover-trigger';
import { ArPopover } from './popover';

@Component({
    template: `<button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click" #trigger="arPopoverTrigger"
    (opened)="opened = opened + 1" (closed)="closed = closed + 1">Open</button>
    <button [arPopoverTriggerFor]="panel" [arPopoverShowArrow]="triggerArrow"
      #second="arPopoverTrigger">Second</button>
    <ng-ar-popover #panel="arPopover" arPopoverSurface [arPopoverOverlapTrigger]="overlap"
      [arPopoverShowArrow]="panelArrow" [arPopoverArrowWidth]="width" [arPopoverArrowColor]="arrowColor">
      <button class="panel-action">Action</button>
    </ng-ar-popover>`,
    imports: [ArPopover, ArPopoverTrigger]
})
class HostComponent {
  @ViewChild('trigger') trigger!: ArPopoverTrigger;
  @ViewChild('panel') panel!: ArPopover;
  @ViewChild('second') second!: ArPopoverTrigger;
  panelArrow = true;
  triggerArrow: boolean | undefined = false;
  overlap = false;
  width = 8;
  arrowColor = 'var(--ar-popover-background, #fff)';
  opened = 0;
  closed = 0;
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
  it('opens and closes from the trigger API and emits events', fakeAsync(() => {
    const host = fixture.componentInstance;
    host.trigger.openPopover();
    fixture.detectChanges();
    tick();
    expect(host.trigger.popoverOpen).toBeTrue();
    expect(overlay.getContainerElement().querySelector('.panel-action')).not.toBeNull();
    expect(host.opened).toBe(1);
    host.trigger.closePopover();
    fixture.detectChanges();
    tick();
    expect(host.trigger.popoverOpen).toBeFalse();
    expect(host.closed).toBe(1);
  }));
  it('uses the shared surface color and preserves explicit arrow overrides', fakeAsync(() => {
    const host = fixture.componentInstance;
    const panelFixture = TestBed.createComponent(ArPopover);
    expect(panelFixture.componentInstance.arrowColor).toBe('var(--ar-popover-background, #fff)');
    panelFixture.destroy();

    // CDK may choose a fallback position after attaching the portal.
    // Flush positioning, then render the classes and styles together.
    const render = () => {
      fixture.detectChanges();
      tick();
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
    render();
    const surface = assertArrow('rgb(255, 255, 255)');
    surface.style.setProperty('--ar-popover-background', '#243b53');
    assertArrow('rgb(36, 59, 83)');

    // A bound color change must update an already-open portal.
    host.arrowColor = '#b45309';
    render();
    assertArrow('rgb(180, 83, 9)');

    host.trigger.closePopover();
    render();
    host.trigger.openPopover();
    render();
    assertArrow('rgb(180, 83, 9)');

    // A trigger-level override must also be respected when reopening.
    host.trigger.closePopover();
    render();
    host.trigger.arrowColor = '#185a43';
    host.trigger.openPopover();
    render();
    assertArrow('rgb(24, 90, 67)');
    host.trigger.closePopover();
    render();
  }));
  it('updates a focused, open panel and removes arrow geometry', fakeAsync(() => {
    const host = fixture.componentInstance;
    const render = () => { fixture.detectChanges(); tick(); fixture.detectChanges(); };
    const arrow = () => overlay.getContainerElement().querySelector('ng-ar-popover-arrow');
    host.trigger.openPopover();
    render();
    const action = overlay.getContainerElement().querySelector<HTMLButtonElement>('.panel-action')!;
    action.focus();
    expect(arrow()).not.toBeNull();
    host.panelArrow = false;
    render();
    expect(arrow()).toBeNull();
    expect(overlay.getContainerElement().querySelector('[data-arrow-edge]')).toBeNull();
    expect(document.activeElement).toBe(action);
    expect(host.opened).toBe(1);
    expect(host.closed).toBe(0);
    host.panelArrow = true;
    render();
    expect(arrow()).not.toBeNull();
    host.width = 0;
    render();
    expect(arrow()).toBeNull();
  }));

  it('uses the active trigger override without changing the shared panel default', fakeAsync(() => {
    const host = fixture.componentInstance;
    const render = () => { fixture.detectChanges(); tick(); fixture.detectChanges(); };
    const arrow = () => overlay.getContainerElement().querySelector('ng-ar-popover-arrow');
    host.second.openPopover();
    render();
    expect(arrow()).toBeNull();
    expect(host.panel.showArrow).toBeTrue();
    host.triggerArrow = true;
    host.panelArrow = false;
    render();
    expect(arrow()).not.toBeNull();
    host.trigger.openPopover();
    render();
    expect(host.second.popoverOpen).toBeFalse();
    expect(arrow()).toBeNull();
    host.panelArrow = true;
    render();
    expect(arrow()).not.toBeNull();
    host.trigger.closePopover();
    host.triggerArrow = undefined;
    render();
    host.second.openPopover();
    render();
    expect(arrow()).not.toBeNull();
    host.second.closePopover();
    host.overlap = true;
    host.triggerArrow = true;
    render();
    host.second.openPopover();
    render();
    expect(arrow()).toBeNull();
  }));

  it('closes when panel content is clicked', fakeAsync(() => {
    const host = fixture.componentInstance;
    host.trigger.openPopover();
    fixture.detectChanges();
    tick();
    (overlay.getContainerElement().querySelector('.panel-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    tick();
    expect(host.trigger.popoverOpen).toBeFalse();
  }));
});

describe('Popover with zoneless scheduling', () => {
  it('renders an imperative overlay open and close without manually refreshing the fixture', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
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
