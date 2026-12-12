import { vi } from 'vitest';
import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective, ArPointerPosition } from './directives';
@Component({
    template: '<div class="ancestor">@if (show()) {<span arAncestorSelector=".ancestor" arAncestorClass="highlight"></span>}<input [arAutofocus]="true"><div arClickOutside [arClickOutsideEnabled]="outsideEnabled()" (arClickOutside)="outside = outside + 1" arPointerTracker (arPointerMove)="position = $event" class="region"></div></div>',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective]
})
class Host { readonly show = signal(true); readonly outsideEnabled = signal(true); outside = 0; position?: ArPointerPosition; }
describe('ArDirectives', () => {
  it('focuses, tracks pointer, emits outside click and cleans up ancestor class', async () => {
    TestBed.configureTestingModule({ imports: [ArClickOutsideDirective, ArAutofocusDirective, ArAncestorClassDirective, ArPointerTrackerDirective, Host] });
    const fixture = TestBed.createComponent(Host); await fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(fixture.nativeElement.querySelector('input')));
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.ancestor')?.classList.contains('highlight')).toBe(true);
    const region = element.querySelector('.region')!;
    region.dispatchEvent(new PointerEvent('pointermove',{clientX:10,clientY:20,pointerType:'mouse',bubbles:true}));
    expect(fixture.componentInstance.position?.x).toBe(10);
    document.body.click(); expect(fixture.componentInstance.outside).toBe(1);
    fixture.componentInstance.outsideEnabled.set(false); await fixture.whenStable();
    document.body.click(); expect(fixture.componentInstance.outside).toBe(1);
    fixture.componentInstance.show.set(false); await fixture.whenStable();
    expect(element.querySelector('.ancestor')?.classList.contains('highlight')).toBe(false);
  });
});
