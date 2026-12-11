# Select Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Select examples](https://actionanand.github.io/angular-lib-demo/select).

Searchable select with CDK overlay, virtual scrolling and customizable templates.

## Install (Angular 18.2)

Version 18.0.0 targets Angular 18.2.14 through the end of the 18.2 patch line, with standalone declarations, compatibility NgModules and partial Ivy. Angular 18 is a historical, unsupported release. The commands below apply after publication.

```bash
npm install @ng-ar/select@18.0.0 @angular/cdk@18.2.14
```

To follow the Angular 18 release line after the tag is available:

```bash
npm install @ng-ar/select@angular-18 @angular/cdk@18.2.14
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

## NgModule compatibility

Import `ArSelectModule` from `@ng-ar/select` for the original module-based integration.


Import `ArSelectModule` from `@ng-ar/select` into the consuming NgModule. For Angular Forms examples, also import FormsModule or ReactiveFormsModule in the consuming module.

Add CDK overlay structural CSS to the global stylesheet:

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

See the [workspace README](https://github.com/actionanand/angular-lib-demo/tree/upgrade/angular-18) for build, test and release instructions. Run the local examples with Node 22.24.0, `npm ci` and `npm start` in that checkout.

Report issues with the package version, Angular version and a minimal reproduction in the [issue tracker](https://github.com/actionanand/angular-lib-demo/issues).

## License

See the [LICENSE](https://github.com/actionanand/angular-lib-demo/blob/upgrade/angular-18/projects/select/LICENSE) included with the package.
