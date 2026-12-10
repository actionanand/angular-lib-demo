import { Component, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ArPopoverModule } from './popover-module';
import { ArPopoverTrigger } from './popover-trigger';

@Component({
  template: `<button [arPopoverTriggerFor]="panel" arPopoverTriggerOn="click" #trigger="arPopoverTrigger"
    (opened)="opened = opened + 1" (closed)="closed = closed + 1">Open</button>
    <ng-ar-popover #panel="arPopover" [arPopoverOverlapTrigger]="false">
      <button class="panel-action">Action</button>
    </ng-ar-popover>`
})
class HostComponent {
  @ViewChild('trigger') trigger!: ArPopoverTrigger;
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
