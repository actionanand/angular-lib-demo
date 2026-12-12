import { vi } from 'vitest';
import { ApplicationRef, Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConnectedPosition, OverlayContainer } from '@angular/cdk/overlay';
import { AR_POPOVER_DATA, ArPopoverRef, ArPopoverService } from './popover-service';

@Component({

  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<button (click)="ref.close(data)">Finish {{ data }}</button>'
})
class StandalonePopoverContent {
  readonly data = inject(AR_POPOVER_DATA) as string;
  readonly ref = inject(ArPopoverRef);
}

describe('ArPopoverService', () => {
  it('follows each resolved connection edge and supports disabling the arrow', async () => {
    TestBed.configureTestingModule({});
    const origin = document.createElement('button');
    origin.style.cssText = 'position:fixed;top:45%;left:45%';
    document.body.appendChild(origin);
    const service = TestBed.inject(ArPopoverService);
    const container = TestBed.inject(OverlayContainer).getContainerElement();
    const positions: [string, ConnectedPosition][] = [
      ['top', {originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8}],
      ['bottom', {originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8}],
      ['left', {originX: 'end', originY: 'center', overlayX: 'start', overlayY: 'center', offsetX: 8}],
      ['right', {originX: 'start', originY: 'center', overlayX: 'end', overlayY: 'center', offsetX: -8}],
    ];
    const render = () => TestBed.inject(ApplicationRef).whenStable();
    try {
      for (const [edge, position] of positions) {
        const ref = service.open({origin, content: 'Hello', positions: [position]});
        await render();
        expect(container.querySelector('ng-ar-popover-arrow')?.getAttribute('data-edge')).toBe(edge);
        ref.close();
      }
      const ref = service.open({origin, content: 'No arrow', showArrow: false});
      await render();
      expect(container.querySelector('ng-ar-popover-arrow')).toBeNull();
      expect(container.textContent).toContain('No arrow');
      ref.close();
      await render();
    } finally {
      origin.remove();
    }
  });

  it('injects shared data and closes standalone component content without an NgModule', () => {
    TestBed.configureTestingModule({});
    const origin = document.createElement('button');
    document.body.appendChild(origin);
    try {
      const service = TestBed.inject(ArPopoverService);
      const ref = service.open<string, string>({ origin, content: StandalonePopoverContent, data: 'saved' });
      const received = vi.fn().mockName('close result');
      ref.afterClosed$.subscribe(received);
      TestBed.inject(ApplicationRef).tick();
      const button = TestBed.inject(OverlayContainer).getContainerElement().querySelector('button')!;
      expect(button.textContent).toContain('Finish saved');
      button.click();
      expect(received.mock.calls).toEqual([[{ type: 'close', data: 'saved' }]]);
    } finally {
      origin.remove();
    }
  });
  it('renders text and returns the explicit close result only once', () => {
    TestBed.configureTestingModule({});
    const origin = document.createElement('button');
    document.body.appendChild(origin);
    const service = TestBed.inject(ArPopoverService);
    const container = TestBed.inject(OverlayContainer);
    const ref = service.open<{id:number}, string>({origin, content:'Hello', data:{id:1}});
    // The service attaches its portal to ApplicationRef, not a test fixture.
    // Run the application change-detection cycle before inspecting its DOM.
    TestBed.inject(ApplicationRef).tick();
    expect(container.getContainerElement().textContent).toContain('Hello');
    const results: unknown[] = [];
    ref.afterClosed$.subscribe(value => results.push(value));
    ref.close('saved');
    ref.close('again');
    expect(results).toEqual([{type:'close', data:'saved'}]);
    origin.remove();
  });
});
