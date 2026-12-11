import { DecimalPipe, NgIf } from '@angular/common';
import { Component } from '@angular/core';
import { ArAncestorClassDirective, ArAutofocusDirective, ArClickOutsideDirective, ArPointerComponent, ArPointerPosition, ArPointerTrackerDirective } from '@ng-ar/directives';

@Component({
    selector: 'app-directives-demo', templateUrl: './directives-demo.html',
    standalone: true,
    imports: [ArAncestorClassDirective, ArAutofocusDirective, ArClickOutsideDirective, ArPointerComponent, ArPointerTrackerDirective, NgIf, DecimalPipe]
})
export class DirectivesDemoComponent {
  outside = 0;
  show = false;
  ancestor = false;
  position: ArPointerPosition = {x:0,y:0,localX:0,localY:0,pointerType:'mouse'};
}
