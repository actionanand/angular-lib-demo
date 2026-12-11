import { NgModule } from '@angular/core';
import { ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective } from './toggle';
const declarations = [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective];
@NgModule({ imports: declarations, exports: declarations })
export class ArToggleModule {}
