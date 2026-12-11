import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArToggleActionDirective, ArToggleButtonComponent, ArToggleComponent, ArToggleOffComponent, ArToggleOnComponent } from '@ng-ar/toggle';

@Component({
    selector: 'app-toggle-demo', templateUrl: './toggle-demo.html',
    standalone: true,
    imports: [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective, ReactiveFormsModule]
})
export class ToggleDemoComponent {
  enabled = false;
  compound = true;
  nested = false;
  custom = false;
  control = new FormControl(true, {nonNullable:true});
}
