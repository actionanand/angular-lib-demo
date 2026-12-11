/* eslint-disable @angular-eslint/directive-selector */
/* eslint-disable @typescript-eslint/no-empty-function */
import { Directive, HostListener, signal } from '@angular/core';

@Directive({
    selector: 'ng-ar-input input',
    standalone: true
})
export class InputRefDirective {

  constructor() { }

  private readonly focusState = signal<boolean>(false);
  get focus(): boolean { return this.focusState(); }
  set focus(value: boolean) { this.focusState.set(value); }

  @HostListener('focus')
  onFocus() {
    this.focus = true;
  }

  @HostListener('blur')
  onBlur() {
    this.focus = false;
  }

}