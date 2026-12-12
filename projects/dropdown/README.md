# Dropdown Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Dropdown examples](https://actionanand.github.io/angular-lib-demo/dropdown).

A lightweight generic dropdown with consumer-owned option and selected value templates.

## Install (Angular 22)

Version 22.0.0 targets the Angular 22 major line starting at 22.0.0. It ships standalone partial Ivy declarations. Install commands apply after publication.

```bash
npm install @ng-ar/dropdown@22.0.0
```

To follow the Angular 22 release line after the tag is available:

```bash
npm install @ng-ar/dropdown@angular-22
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArDropdownComponent } from '@ng-ar/dropdown';

@Component({
  standalone: true,
  imports: [ArDropdownComponent],
  template: `<ng-ar-dropdown [options]="['Red', 'Blue']"></ng-ar-dropdown>`
})
export class ExampleComponent {}
```

Import `ReactiveFormsModule` when binding a form control.

## Upgrade from Angular 21

Presentation inputs and projected/view queries now use callable signals. Function inputs such as `compareWith` are read as `component.compareWith()`. Outputs support `.subscribe()`; use `outputToObservable()` for an RxJS stream. The writable value and options APIs and ControlValueAccessor bridge remain available for Reactive, Template-driven, and Signal Forms.

## Upgrade from Angular 18

Replace `ArDropdownModule` with direct imports of the standalone declarations used by the consuming feature. Import `FormsModule` or `ReactiveFormsModule` if the feature uses Angular Forms. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { ArDropdownComponent } from '@ng-ar/dropdown';

@NgModule({ imports: [ArDropdownComponent] })
export class FeatureModule {}
```

## Basic usage

```html
<ng-ar-dropdown [options]="languages" [(value)]="language"></ng-ar-dropdown>
```

Options may be strings, numbers or objects. The model contains the selected option itself.

## Custom dropdown, including images and actions

```html
<ng-ar-dropdown [options]="products" [(value)]="product" [selectedTemplate]="selected">
  <ng-template #optionTemplate let-item let-i="index" let-selected="selected">
    <img [src]="item.image" [alt]="item.name">
    <strong>{{ item.name }}</strong>
    <button type="button" (click)="$event.stopPropagation(); buy(item)">Buy now</button>
  </ng-template>
</ng-ar-dropdown>
<ng-template #selected let-item>{{ item?.name || 'Choose product' }}</ng-template>
```

For reactive forms, bind [formControl] to the dropdown itself, with a control holding an option or null. For example, use new FormControl<string | null>(null) with string options. Import ReactiveFormsModule in your consuming module.

The option context also exposes `select()` for explicit selection. Use stopPropagation for independent actions; avoid placing interactive content in the selected template (the trigger is a button).

## API

| Input | Description |
|---|---|
| options | Readonly array of options |
| value | Selected object/primitive or null; two-way binding via valueChange |
| label, placeholder | Empty selection text |
| labelKey | Object label property, defaults to name |
| compareWith | Equality function, defaults to Object.is |
| optionDisabled | Predicate for unavailable options |
| disabled | Disable interaction |
| closeOnSelect | Defaults to true |
| selectedTemplate | Custom selected-value template ($implicit: value) |
| optionTemplate | Custom option template ($implicit, index, selected, select) |

Projected #optionTemplate and #selectedTemplate are accepted. Outputs: valueChange, selectionChanged, opened, closed. Methods: open, close, toggle, select. Arrow keys move the active option; Enter/Space selects; Escape dismisses. The trigger supports Angular Forms (ControlValueAccessor). Style with --ar-dropdown-bg, --ar-dropdown-color, --ar-dropdown-border and --ar-dropdown-highlight. The panel is inline-positioned; use an unclipped parent.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-22) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-22/projects/dropdown/LICENSE) included with the package.
