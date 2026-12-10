import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective } from './toggle';
const declarations = [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective];
@NgModule({ imports: [CommonModule], declarations, exports: declarations })
export class ArToggleModule {}
