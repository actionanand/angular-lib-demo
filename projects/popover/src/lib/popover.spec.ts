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
    </ng-ar-popover>`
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
    await TestBed.configureTestingModule({imports: [ArPopoverModule, NoopAnimationsModule], declarations: [HostComponent]}).compileComponents();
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
    // Verify the library default independently of any demo styling or input.
    const panelFixture = TestBed.createComponent(ArPopover);
    expect(panelFixture.componentInstance.arrowColor).toBe('var(--ar-popover-background, #fff)');
    panelFixture.destroy();
    host.trigger.openPopover();
    fixture.detectChanges();
    tick();
    const surface = overlay.getContainerElement().querySelector('.ng-ar-popover-panel') as HTMLElement;
    const arrow = surface.querySelector('.ng-ar-popover-direction-arrow') as HTMLElement;
    const color = () => {
      const computed = getComputedStyle(arrow);
      return host.panel.positionY === 'below' ? computed.borderTopColor : computed.borderBottomColor;
    };
    expect(color()).toBe('rgb(255, 255, 255)');
    surface.style.setProperty('--ar-popover-background', '#243b53');
    expect(color()).toBe('rgb(36, 59, 83)');
    host.trigger.closePopover();
    fixture.detectChanges();
    tick();
    host.arrowColor = '#b45309';
    fixture.detectChanges();
    host.trigger.openPopover();
    fixture.detectChanges();
    tick();
    const explicitArrow = overlay.getContainerElement().querySelector('.ng-ar-popover-direction-arrow') as HTMLElement;
    const explicitStyle = getComputedStyle(explicitArrow);
    expect(host.panel.positionY === 'below' ? explicitStyle.borderTopColor : explicitStyle.borderBottomColor).toBe('rgb(180, 83, 9)');
    host.trigger.closePopover();
    fixture.detectChanges();
    tick();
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
