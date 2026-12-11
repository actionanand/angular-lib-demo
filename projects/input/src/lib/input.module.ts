import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { SvgIconModule } from '@ng-ar/svg-icon';

import { InputRefDirective } from './directives/input-ref.directive';
import { InputComponent } from './input/input.component';

@NgModule({
  imports: [InputComponent, InputRefDirective, SvgIconModule.forRoot()],
  exports: [InputComponent, InputRefDirective],
  providers: [provideHttpClient(withInterceptorsFromDi())]
})
export class InputModule {}
