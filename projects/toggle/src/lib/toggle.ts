
import { Component, Directive, computed, contentChild, forwardRef, inject, input, OnChanges, SimpleChanges, model, output, signal } from '@angular/core';
import { ControlValueAccessor } from '@angular/forms';
import type { FormCheckboxControl } from '@angular/forms/signals';

@Component({
    selector: 'ng-ar-toggle',
    template: '<ng-content></ng-content>@if (!compound() && !projectedButton()) {<button type="button" class="ar-toggle-switch" role="switch" [attr.aria-checked]="on" [attr.aria-label]="label()" [disabled]="isDisabled()" [attr.aria-readonly]="readonly()" (click)="toggle()" (blur)="markTouched()"><span></span></button>}',
    styles: [':host{display:inline-flex;align-items:center;gap:.5rem}.ar-toggle-switch{display:inline-flex;align-items:center;width:44px;height:24px;border:0;border-radius:999px;background:#9ca3af;padding:3px;cursor:pointer}.ar-toggle-switch span{width:18px;height:18px;border-radius:50%;background:white}.ar-toggle-switch[aria-checked=true]{background:var(--ar-toggle-active,#185a43);justify-content:flex-end}.ar-toggle-switch:disabled{opacity:.5;cursor:not-allowed}']
})
export class ArToggleComponent implements OnChanges, ControlValueAccessor, FormCheckboxControl {
  readonly checked = model(false);
  readonly touch = output<void>();
  readonly onInput = input(false, { alias: 'on' });
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['onInput']) this.on = this.onInput();
  }

  get on(): boolean { return this.checked(); }
  set on(value: boolean) { this.checked.set(value); }
  readonly disabled = input(false);
  readonly readonly = input(false);
  private readonly disabledByForms = signal(false);
  readonly isDisabled = computed(() => this.disabled() || this.disabledByForms());
  readonly label = input('Toggle');
  readonly compound = input(false);
  readonly projectedButton = contentChild(forwardRef(() => ArToggleButtonComponent));
  readonly onChange = output<boolean>();
  readonly toggled = output<boolean>();
  private change: (value: boolean) => void = () => {};
  private onTouched: () => void = () => {};
  toggle(): void { this.setOnState(!this.on); }
  setOnState(value: boolean): void {
    if (this.isDisabled() || this.readonly() || this.on === value) return;
    this.on = value;
    this.onChange.emit(value);
    this.toggled.emit(value);
    this.change(value);
  }
  markTouched(): void { this.touch.emit(); this.onTouched(); }
  writeValue(value: boolean | null): void { this.on = !!value; }
  registerOnChange(fn: (value: boolean) => void): void { this.change = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabledByForms.set(disabled); }
}

@Component({
  selector: 'ng-ar-toggle-button',
  template: '<button type="button" role="switch" [attr.aria-checked]="toggle.on" [attr.aria-label]="toggle.label()" [disabled]="toggle.isDisabled()" [attr.aria-readonly]="toggle.readonly()" (click)="toggle.toggle()" (blur)="toggle.markTouched()"><ng-content></ng-content><span class="knob" aria-hidden="true"></span></button>',
    styles: ['button{display:inline-flex;align-items:center;gap:.4rem;border:0;border-radius:999px;background:#9ca3af;padding:3px;min-width:44px;height:24px;color:white;cursor:pointer}button[aria-checked=true]{background:var(--ar-toggle-active,#185a43);justify-content:flex-end}.knob{width:18px;height:18px;border-radius:50%;background:white}button:disabled{opacity:.5;cursor:not-allowed}']
})
export class ArToggleButtonComponent {
  readonly toggle = inject(ArToggleComponent);
}
@Component({
    imports: [], selector: 'ng-ar-toggle-on',
    template: '@if (toggle.on) {<ng-content></ng-content>}'
})
export class ArToggleOnComponent { readonly toggle = inject(ArToggleComponent); }
@Component({
    imports: [], selector: 'ng-ar-toggle-off',
    template: '@if (!toggle.on) {<ng-content></ng-content>}'
})
export class ArToggleOffComponent { readonly toggle = inject(ArToggleComponent); }
@Directive({selector: '[arToggleAction]', host: { '(click)': 'activate()' } })
export class ArToggleActionDirective {
  private readonly toggle = inject(ArToggleComponent);
  readonly arToggleAction = input(true);
  activate(): void { if (this.arToggleAction()) this.toggle.toggle(); }
}
