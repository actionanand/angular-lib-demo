import { Component, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ArPopoverModule } from './popover-module';
import { ArPopoverTrigger } from './popover-trigger';
import { ArPopover } from './popover';

@Component({
    template: `<button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click" #trigger="arPopoverTrigger"
    (opened)="opened = opened + 1" (closed)="closed = closed + 1">Open</button>
    <ng-ar-popover #panel="arPopover" [arPopoverOverlapTrigger]="false" [arPopoverArrowColor]="arrowColor">
      <button class="panel-action">Action</button>
    </ng-ar-popover>`,
    standalone: true,
    imports: [ArPopoverModule]
})
class HostComponent {
  @ViewChild('trigger') trigger!: ArPopoverTrigger;
  @ViewChild('panel') panel!: ArPopover;
  arrowColor = 'var(--ar-popover-background, #fff)';
  opened = 0;
  closed = 0;
}

describe('Popover', () => {
  let fixture: ComponentFixture<HostComponent>;
  let overlay: OverlayContainer;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ArPopoverModule, NoopAnimationsModule, HostComponent] }).compileComponents();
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
      const arrow = surface.querySelector('.ng-ar-popover-direction-arrow') as HTMLElement;
      expect(arrow).not.toBeNull();
      const below = surface.classList.contains('ng-ar-popover-below');
      expect(surface.classList.contains('ng-ar-popover-above')).toBe(!below);
      const computed = getComputedStyle(arrow);
      // Assert the actual visible border, rather than a requested CDK position.
      expect(parseFloat(below ? computed.borderTopWidth : computed.borderBottomWidth)).toBeGreaterThan(0);
      expect(parseFloat(below ? computed.borderBottomWidth : computed.borderTopWidth)).toBe(0);
      expect(below ? computed.borderTopColor : computed.borderBottomColor).toBe(expected);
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
