import { Component } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ArDirectivesModule } from './directives.module';
import { ArPointerPosition } from './directives';
@Component({
    template: '<div class="ancestor"><span *ngIf="show" arAncestorSelector=".ancestor" arAncestorClass="highlight"></span><input arAutofocus [arAutofocus]="true"><div arClickOutside (arClickOutside)="outside = outside + 1" arPointerTracker (arPointerMove)="position = $event" class="region"></div></div>',
    standalone: true,
    imports: [ArDirectivesModule, NgIf]
})
class Host { show = true; outside = 0; position?: ArPointerPosition; }
describe('ArDirectives', () => {
  it('focuses, tracks pointer, emits outside click and cleans up ancestor class', fakeAsync(() => {
    TestBed.configureTestingModule({ imports: [ArDirectivesModule, Host] });
    const fixture = TestBed.createComponent(Host); fixture.detectChanges(); tick();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.ancestor')?.classList.contains('highlight')).toBeTrue();
    const region = element.querySelector('.region')!;
    region.dispatchEvent(new PointerEvent('pointermove',{clientX:10,clientY:20,pointerType:'mouse',bubbles:true}));
    expect(fixture.componentInstance.position?.x).toBe(10);
    document.body.click(); expect(fixture.componentInstance.outside).toBe(1);
    fixture.componentInstance.show = false; fixture.detectChanges();
    expect(element.querySelector('.ancestor')?.classList.contains('highlight')).toBeFalse();
  }));
});
import { NgIf } from '@angular/common';
