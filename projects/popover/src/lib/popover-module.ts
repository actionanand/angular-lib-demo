import { NgModule } from '@angular/core';
import { ArPopover } from './popover';
import { ArPopoverTrigger } from './popover-trigger';
import { ArPopoverTarget } from './popover-target';

@NgModule({
  imports: [ArPopover, ArPopoverTrigger, ArPopoverTarget],
  exports: [ArPopover, ArPopoverTrigger, ArPopoverTarget]
})
export class ArPopoverModule {}
