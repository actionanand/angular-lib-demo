/* eslint-disable @typescript-eslint/no-empty-function */
/* eslint-disable @angular-eslint/no-empty-lifecycle-method */
import { Component, OnInit, inject, signal } from '@angular/core';

import { SvgIconRegistryService, SvgIconComponent } from '@ng-ar/svg-icon';
import { icons as i, InputComponent, InputRefDirective as SvgInputRefDirective } from '@ng-ar/input'
import { BgSvgComponent } from '@ng-ar/bg-svg';
import { MdInputComponent, InputRefDirective as MdInputRefDirective } from '@ng-ar/md-input';
import { NgTemplateOutlet } from '@angular/common';

@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    styleUrls: ['./home.component.scss'],
    standalone: true,
    imports: [BgSvgComponent, MdInputComponent, MdInputRefDirective, InputComponent, SvgInputRefDirective, SvgIconComponent, NgTemplateOutlet]
})
export class HomeComponent implements OnInit {

  availableIcons = [i.ADDRESS, i.CALENDAR, i.CREDIT_CARD, i.EMAIL, i.EYE_SLASH, i.IMAGE, i.KEY, i.LINK, i.LOCK, i.MONEY,
    i.NIB, i.PENCIL, i.PHONE, i.POST, i.USER, i.WRITING_HAND];

  private readonly iconRegServ = inject(SvgIconRegistryService);

  constructor() {
    this.availableIcons.forEach(icon => {
      this.iconRegServ.addSvg(icon.icon, icon.svg);
    });
  }

  readonly showMdInput = signal(true);

  pencil = i.PENCIL.icon;


  ngOnInit(): void {
  }

  onFlipInputs() {
    this.showMdInput.update(visible => !visible);
  }

}
