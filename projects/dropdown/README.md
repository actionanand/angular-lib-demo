# Dropdown Library

**Live demo:** [Angular Library Demo](https://actionanand.github.io/angular-lib-demo/) · [Dropdown examples](https://actionanand.github.io/angular-lib-demo/dropdown).

A lightweight generic dropdown with consumer-owned option and selected value templates.

## Install (Angular 15.2)

Angular 15 compatibility release 15.0.1. If not yet published, build and install the workspace tarball.

```bash
npm install @ng-ar/dropdown@15.0.1
```

Import `ArDropdownModule` from `@ng-ar/dropdown` into the consuming NgModule. For Angular Forms examples, also import FormsModule or ReactiveFormsModule in the consuming module.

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


## Demo and validation

Run `npm ci && npm start` from the workspace and select the dropdown page. The examples consume the built npm entry point.

```bash
npx ng build dropdown --configuration production
npx ng test dropdown --watch=false --browsers=ChromeHeadless
npm pack ./dist/dropdown --pack-destination dist
```

Publish only after passing build and tests. License: MIT (see LICENSE).
