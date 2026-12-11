
import { Component, ContentChild, Directive, EventEmitter, HostListener, forwardRef, Input, Output, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({ standalone: true, imports: [], selector: 'ng-ar-toggle',
  template: '<ng-content></ng-content>@if (!compound && !projectedButton) {<button type="button" class="ar-toggle-switch" role="switch" [attr.aria-checked]="on" [attr.aria-label]="label" [disabled]="disabled" (click)="toggle()" (blur)="touch()"><span></span></button>}',
  styles: [':host{display:inline-flex;align-items:center;gap:.5rem}.ar-toggle-switch{display:inline-flex;align-items:center;width:44px;height:24px;border:0;border-radius:999px;background:#9ca3af;padding:3px;cursor:pointer}.ar-toggle-switch span{width:18px;height:18px;border-radius:50%;background:white}.ar-toggle-switch[aria-checked=true]{background:var(--ar-toggle-active,#185a43);justify-content:flex-end}.ar-toggle-switch:disabled{opacity:.5;cursor:not-allowed}'],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ArToggleComponent), multi: true }]
})
export class ArToggleComponent implements ControlValueAccessor {
  private readonly onState = signal<boolean>(false);
  @Input() get on(): boolean { return this.onState(); }
  set on(value: boolean) { this.onState.set(value); }
  private readonly disabledState = signal<boolean>(false);
  @Input() get disabled(): boolean { return this.disabledState(); }
  set disabled(value: boolean) { this.disabledState.set(value); }
  @Input() label = 'Toggle';
  @Input() compound = false;
  @ContentChild(forwardRef(() => ArToggleButtonComponent)) projectedButton?: ArToggleButtonComponent;
  @Output() onChange = new EventEmitter<boolean>();
  @Output() toggled = new EventEmitter<boolean>();
  private change: (value: boolean) => void = () => {};
  private touched: () => void = () => {};
  toggle(): void { this.setOnState(!this.on); }
  setOnState(value: boolean): void {
    if (this.disabled || this.on === value) return;
    this.on = value;
    this.onChange.emit(value);
    this.toggled.emit(value);
    this.change(value);
  }
  touch(): void { this.touched(); }
  writeValue(value: boolean | null): void { this.on = !!value; }
  registerOnChange(fn: (value: boolean) => void): void { this.change = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; }
}

@Component({ standalone: true,
  selector: 'ng-ar-toggle-button',
  template: '<button type="button" role="switch" [attr.aria-checked]="toggle.on" [attr.aria-label]="toggle.label" [disabled]="toggle.disabled" (click)="toggle.toggle()" (blur)="toggle.touch()"><ng-content></ng-content><span class="knob" aria-hidden="true"></span></button>',
  styles: ['button{display:inline-flex;align-items:center;gap:.4rem;border:0;border-radius:999px;background:#9ca3af;padding:3px;min-width:44px;height:24px;color:white;cursor:pointer}button[aria-checked=true]{background:var(--ar-toggle-active,#185a43);justify-content:flex-end}.knob{width:18px;height:18px;border-radius:50%;background:white}button:disabled{opacity:.5;cursor:not-allowed}']
})
export class ArToggleButtonComponent {
  constructor(public toggle: ArToggleComponent) {}
}
@Component({ standalone: true, imports: [], selector: 'ng-ar-toggle-on', template: '@if (toggle.on) {<ng-content></ng-content>}' })
export class ArToggleOnComponent { constructor(public toggle: ArToggleComponent) {} }
@Component({ standalone: true, imports: [], selector: 'ng-ar-toggle-off', template: '@if (!toggle.on) {<ng-content></ng-content>}' })
export class ArToggleOffComponent { constructor(public toggle: ArToggleComponent) {} }
@Directive({ standalone: true, selector: '[arToggleAction]' })
export class ArToggleActionDirective {
  constructor(private toggle: ArToggleComponent) {}
  @Input() arToggleAction = true;
  @HostListener('click') activate(): void { if (this.arToggleAction) this.toggle.toggle(); }
}
