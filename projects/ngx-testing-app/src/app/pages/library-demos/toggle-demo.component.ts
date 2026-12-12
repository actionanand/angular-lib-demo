import { Component, signal } from '@angular/core';
import { disabled, form, FormField } from '@angular/forms/signals';
import { ArToggleActionDirective, ArToggleButtonComponent, ArToggleComponent, ArToggleOffComponent, ArToggleOnComponent } from '@ng-ar/toggle';

@Component({
    selector: 'app-toggle-demo', templateUrl: './toggle-demo.html',
    imports: [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ArToggleActionDirective, FormField]
})
export class ToggleDemoComponent {
  enabled = false;
  compound = true;
  nested = false;
  custom = false;
  readonly preferences = signal({ enabled: true });
  readonly preferenceDisabled = signal(false);
  readonly fields = form(this.preferences, schema => {
    disabled(schema.enabled, () => this.preferenceDisabled());
  });
}
