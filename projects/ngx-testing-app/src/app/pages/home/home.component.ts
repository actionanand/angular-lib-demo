import { Component, inject, signal } from '@angular/core';

import { SvgIconRegistryService, SvgIconComponent } from '@ng-ar/svg-icon';
import { icons as i, InputComponent, InputRefDirective as SvgInputRefDirective } from '@ng-ar/input'
import { BgSvgComponent } from '@ng-ar/bg-svg';
import { MdInputComponent, InputRefDirective as MdInputRefDirective } from '@ng-ar/md-input';
import { NgTemplateOutlet } from '@angular/common';
import { email, form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    styleUrls: ['./home.component.scss'],
    imports: [BgSvgComponent, MdInputComponent, MdInputRefDirective, InputComponent, SvgInputRefDirective, SvgIconComponent, NgTemplateOutlet, FormField, RouterLink]
})
export class HomeComponent  {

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


  readonly emailModel = signal({ material: '', svg: '' });
  readonly emailFields = form(this.emailModel, fields => {
    email(fields.material);
    email(fields.svg);
  });

  onFlipInputs() {
    this.showMdInput.update(visible => !visible);
  }

}
