import { DecimalPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { ArAncestorClassDirective, ArAutofocusDirective, ArClickOutsideDirective, ArPointerComponent, ArPointerPosition, ArPointerTrackerDirective } from '@ng-ar/directives';

@Component({
    selector: 'app-directives-demo', templateUrl: './directives-demo.html',
    standalone: true,
    imports: [ArAncestorClassDirective, ArAutofocusDirective, ArClickOutsideDirective, ArPointerComponent, ArPointerTrackerDirective, DecimalPipe]
})
export class DirectivesDemoComponent {
  readonly outside = signal(0);
  readonly show = signal(false);
  readonly ancestor = signal(false);
  readonly position = signal<ArPointerPosition>({ x: 0, y: 0, localX: 0, localY: 0, pointerType: 'mouse' });

  countOutsideClick(): void {
    this.outside.update(count => count + 1);
  }
}
