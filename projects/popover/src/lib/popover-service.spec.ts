import { ApplicationRef, Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { NoopAnimationsModule, provideNoopAnimations } from '@angular/platform-browser/animations';
import { ArPopoverModule } from './popover-module';
import { AR_POPOVER_DATA, ArPopoverRef, ArPopoverService } from './popover-service';

@Component({
  standalone: true,
  template: '<button (click)="ref.close(data)">Finish {{ data }}</button>'
})
class StandalonePopoverContent {
  readonly data = inject(AR_POPOVER_DATA) as string;
  readonly ref = inject(ArPopoverRef);
}

describe('ArPopoverService', () => {
  it('injects shared data and closes standalone component content without an NgModule', () => {
    TestBed.configureTestingModule({ providers: [provideNoopAnimations()] });
    const origin = document.createElement('button');
    document.body.appendChild(origin);
    try {
      const service = TestBed.inject(ArPopoverService);
      const ref = service.open<string, string>({ origin, content: StandalonePopoverContent, data: 'saved' });
      const received = jasmine.createSpy('close result');
      ref.afterClosed$.subscribe(received);
      TestBed.inject(ApplicationRef).tick();
      const button = TestBed.inject(OverlayContainer).getContainerElement().querySelector('button')!;
      expect(button.textContent).toContain('Finish saved');
      button.click();
      expect(received).toHaveBeenCalledOnceWith({ type: 'close', data: 'saved' });
    } finally {
      origin.remove();
    }
  });
  it('renders text and returns the explicit close result only once', () => {
    TestBed.configureTestingModule({imports:[ArPopoverModule, NoopAnimationsModule]});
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
