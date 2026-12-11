/* eslint-disable @angular-eslint/directive-selector */
/* eslint-disable @typescript-eslint/no-empty-function */
import { Directive, signal } from '@angular/core';

@Directive({
    selector: 'ng-ar-input input',
    host: { '(focus)': 'onFocus()', '(blur)': 'onBlur()' }
})
export class InputRefDirective {

  private readonly focusState = signal<boolean>(false);
  get focus(): boolean { return this.focusState(); }
  set focus(value: boolean) { this.focusState.set(value); }

  onFocus() {
    this.focus = true;
  }

  onBlur() {
    this.focus = false;
  }

}
