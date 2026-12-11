import { Directive, ElementRef } from '@angular/core';


@Directive({
    selector: 'ng-ar-popover-target, [arPopoverTarget]',
    exportAs: 'arPopoverTarget',
    standalone: true
})
export class ArPopoverTarget { // tslint:disable-line:directive-class-suffix

  constructor(public _elementRef: ElementRef) { }

}
