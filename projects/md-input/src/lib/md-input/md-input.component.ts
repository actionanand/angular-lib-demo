import { AfterContentInit, Component, input, contentChild } from '@angular/core';

import { InputRefDirective } from '../directives/input-ref.directive';

@Component({
    selector: 'ng-ar-md-input',
    templateUrl: './md-input.component.html',
    styleUrls: ['./md-input.component.scss'],
    host: { '[class.input-focus]': 'isInputFocus' }
})
export class MdInputComponent implements AfterContentInit {
  readonly icon = input('edit');
  readonly inputEl = contentChild(InputRefDirective);

  ngAfterContentInit(): void {
    if (!this.inputEl()) {
      console.error('"ng-ar-md-input" needed an "input" element inside.');
    }
  }

  get isInputFocus() {
    return this.inputEl()?.focus ?? false;
  }
}
