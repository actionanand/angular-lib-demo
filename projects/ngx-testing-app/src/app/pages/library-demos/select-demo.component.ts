import { JsonPipe } from '@angular/common';
import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArSelectComponent } from '@ng-ar/select';

@Component({
    selector: 'app-select-demo', templateUrl: './select-demo.html',
    standalone: true,
    imports: [ArSelectComponent, ReactiveFormsModule, JsonPipe]
})
export class SelectDemoComponent {
  items = Array.from({length:10000}, (_,id) => ({id,label:'Item #' + id}));
  value: unknown = null;
  multiple: unknown = [];
  control = new FormControl<number | null>(3);
}
