# Select Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Select examples](https://actionanand.github.io/angular-lib-demo/select).

Searchable select with CDK overlay, virtual scrolling and customizable templates.

## Install (Angular 22)

Version 22.0.0 targets the Angular 22 major line starting at 22.0.0. It ships standalone partial Ivy declarations. Install commands apply after publication.

```bash
npm install @ng-ar/select@22.0.0 @angular/cdk@22.0.0
```

To follow the Angular 22 release line after the tag is available:

```bash
npm install @ng-ar/select@angular-22 @angular/cdk@22.0.0
```

## Standalone usage (recommended)

```ts
import { Component } from '@angular/core';
import { ArSelectComponent } from '@ng-ar/select';

@Component({
  standalone: true,
  imports: [ArSelectComponent],
  template: `<ng-ar-select [options]="['Red', 'Blue']"></ng-ar-select>`
})
export class ExampleComponent {}
```

Import `ReactiveFormsModule` for forms and include the CDK overlay CSS.

## Upgrade from Angular 21

Presentation inputs and queries now use callable signals. Outputs support `.subscribe()`; use `outputToObservable()` for an RxJS stream. The writable value and options APIs and ControlValueAccessor bridge remain available for Reactive, Template-driven, and Signal Forms.

## Upgrade from Angular 18

Replace `ArSelectModule` with direct imports of the standalone declarations used by the consuming feature. Import `FormsModule` or `ReactiveFormsModule` if the feature uses Angular Forms. Existing NgModule applications put the same declarations in their `imports`.

```typescript
import { NgModule } from '@angular/core';
import { ArSelectComponent } from '@ng-ar/select';

@NgModule({ imports: [ArSelectComponent] })
export class FeatureModule {}
```

Include the CDK overlay stylesheet in the global styles.

```scss
@import '@angular/cdk/overlay-prebuilt.css';
```

## Usage

```typescript
items = Array.from({length: 10000}, (_, id) => ({id, label: 'Item #' + id}));
selected: unknown = null;
```

```html
<ng-ar-select [options]="items" [(value)]="selected">
  <ng-template #optionTemplate let-item let-selected="selected">
    {{ selected ? '✓' : '' }} {{ item.label }}
  </ng-template>
</ng-ar-select>
```

Use [multiple]="true" with an array model. For reactive forms, bind [formControl] to the select itself; use a FormControl<number | null> for numeric IDs or a FormControl<number[]> for multiple numeric IDs. Single selection returns the item ID; multiple selection returns an array of IDs. Primitives are their own IDs. Use unique stable IDs. Forms work through ControlValueAccessor.

| Input | Description |
|---|---|
| options | Readonly options array |
| value | ID, null, or array of IDs |
| labelKey, idKey | Object keys; defaults label, id |
| placeholder, searchPlaceholder | Empty selection and search hints |
| multiple, disabled | Boolean configuration |
| itemSize | Fixed virtual row height, default 36px |
| visibleOptions | Maximum visible rows, default 6 |
| optionDisabled | Disabled option predicate |
| searchFn | Optional custom (option, query) filter |
| optionTemplate | Custom row context ($implicit, index, selected) |
| selectedTemplate | Selected options array as $implicit |

Outputs: valueChange, selectChange, opened, closed. Methods: open, close, toggle, select, clear, search. Default search is case-insensitive. Fixed-height virtual rows are intended for compact content; use Dropdown for complex variable-height cards. Escape, arrow and Enter keys work through trigger and overlay.


## Development and support

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-22) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-22/projects/select/LICENSE) included with the package.
