import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { OverlayModule } from '@angular/cdk/overlay';

import { ArPopover } from './popover';
import { ArPopoverTrigger } from './popover-trigger';
import { ArPopoverTarget } from './popover-target';
import { ArPopoverContentComponent } from './popover-service';
import { A11yModule } from '@angular/cdk/a11y';

@NgModule({
  imports: [
    OverlayModule,
    CommonModule,
    A11yModule
  ],
  exports: [ArPopover, ArPopoverTrigger, ArPopoverTarget],
  declarations: [ArPopover, ArPopoverTrigger, ArPopoverTarget, ArPopoverContentComponent],
})
export class ArPopoverModule {}
