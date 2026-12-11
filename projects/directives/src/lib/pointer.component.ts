import { Component, ContentChild, TemplateRef } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ArPointerPosition, ArPointerTrackerDirective } from './directives';

@Component({
  standalone: true,
  imports: [ArPointerTrackerDirective, NgTemplateOutlet],
  selector: 'ng-ar-pointer',
  template: '<div arPointerTracker #tracker="arPointerTracker"><ng-container *ngTemplateOutlet="template || fallback; context: tracker.position"></ng-container><ng-template #fallback let-x="x" let-y="y">{{ x }}, {{ y }}</ng-template></div>'
})
export class ArPointerComponent {
  @ContentChild(TemplateRef) template?: TemplateRef<ArPointerPosition>;
}
