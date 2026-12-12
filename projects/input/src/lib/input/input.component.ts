/* eslint-disable @angular-eslint/component-selector */
import { AfterContentInit, Component, input, contentChild, inject } from '@angular/core';

import { SvgIconRegistryService, SvgIconComponent } from '@ng-ar/svg-icon';

import { InputRefDirective } from '../directives/input-ref.directive';
import * as i from '../shared/svg-files';

const SVG_ICONS = [
  i.ADDRESS, i.CALENDAR, i.CREDIT_CARD, i.EMAIL, i.EYE_SLASH, i.IMAGE, i.KEY, i.LINK, i.LOCK, i.MONEY, i.NIB,
  i.PENCIL, i.PHONE, i.POST, i.USER, i.WRITING_HAND
];

@Component({
    selector: 'ng-ar-input',
    templateUrl: './input.component.html',
    styleUrls: ['./input.component.scss'],
    host: { '[class.input-focus]': 'isInputFocus' },
    imports: [SvgIconComponent]
})
export class InputComponent implements AfterContentInit {
  readonly icon = input(i.WRITING_HAND.icon);
  readonly src = input<string>();
  readonly isSrcUrl = input(false);
  readonly isIconColorChange = input(true);

  readonly inputEl = contentChild(InputRefDirective);

  constructor() {
    const iconRegistry = inject(SvgIconRegistryService);
    SVG_ICONS.forEach(icon => {
      iconRegistry.addSvg(icon.icon, icon.svg);
    });
  }

  ngAfterContentInit(): void {
    if (!this.inputEl()) {
      console.error('"ng-ar-input" needed an "input" element inside.');
    }
  }

  get isInputFocus() {
    return this.inputEl()?.focus ?? false;
  }

}
