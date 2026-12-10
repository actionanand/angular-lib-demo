import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { ArPopoverModule } from './popover-module';
import { ArPopoverService } from './popover-service';

describe('ArPopoverService', () => {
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
