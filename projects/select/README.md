# Select Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Select examples](https://actionanand.github.io/angular-lib-demo/select).

Searchable select with CDK overlay, virtual scrolling and customizable templates.

## Install (Angular 15.2)

Angular 15 compatibility release 15.0.1. If not yet published, build and install the workspace tarball.

```bash
npm install @ng-ar/select@15.0.1 @angular/cdk@15.2.2
```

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

Use [multiple]="true" with an array model. Single selection returns the item ID; multiple selection returns an array of IDs. Primitives are their own IDs. Use unique stable IDs. Forms work through ControlValueAccessor.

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


## Demo and validation

Run `npm ci && npm start` from the workspace and select the select page. The examples consume the built npm entry point.

```bash
npx ng build select --configuration production
npx ng test select --watch=false --browsers=ChromeHeadless
npm pack ./dist/select --pack-destination dist
```

Publish only after passing build and tests. License: MIT (see LICENSE).
