import { Component } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective, ArPointerPosition } from './directives';
@Component({
    template: '<div class="ancestor">@if (show) {<span arAncestorSelector=".ancestor" arAncestorClass="highlight"></span>}<input arAutofocus [arAutofocus]="true"><div arClickOutside [arClickOutsideEnabled]="outsideEnabled" (arClickOutside)="outside = outside + 1" arPointerTracker (arPointerMove)="position = $event" class="region"></div></div>',
    imports: [ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective]
})
class Host { show = true; outsideEnabled = true; outside = 0; position?: ArPointerPosition; }
describe('ArDirectives', () => {
  it('focuses, tracks pointer, emits outside click and cleans up ancestor class', fakeAsync(() => {
    TestBed.configureTestingModule({ imports: [ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective, Host] });
    const fixture = TestBed.createComponent(Host); fixture.detectChanges(); tick();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.ancestor')?.classList.contains('highlight')).toBeTrue();
    const region = element.querySelector('.region')!;
    region.dispatchEvent(new PointerEvent('pointermove',{clientX:10,clientY:20,pointerType:'mouse',bubbles:true}));
    expect(fixture.componentInstance.position?.x).toBe(10);
    document.body.click(); expect(fixture.componentInstance.outside).toBe(1);
    fixture.componentInstance.outsideEnabled = false; fixture.detectChanges();
    document.body.click(); expect(fixture.componentInstance.outside).toBe(1);
    fixture.componentInstance.show = false; fixture.detectChanges();
    expect(element.querySelector('.ancestor')?.classList.contains('highlight')).toBeFalse();
  }));
});
