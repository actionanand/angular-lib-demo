import { Directive, ElementRef, inject } from '@angular/core';


@Directive({
    selector: 'ng-ar-popover-target, [arPopoverTarget]',
    exportAs: 'arPopoverTarget'
})
export class ArPopoverTarget {
  _elementRef = inject(ElementRef);

}
