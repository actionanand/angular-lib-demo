import { Component, ContentChild, ElementRef, EventEmitter, forwardRef, HostListener, Input, Output, TemplateRef, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { NgTemplateOutlet, NgIf, NgFor } from '@angular/common';

export interface ArDropdownOptionContext<T> {
  $implicit: T;
  index: number;
  selected: boolean;
  select: () => void;
}
@Component({
    selector: 'ng-ar-dropdown',
    templateUrl: './dropdown.component.html',
    styleUrls: ['./dropdown.component.scss'],
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ArDropdownComponent), multi: true }],
    standalone: true,
    imports: [NgTemplateOutlet, NgIf, NgFor]
})
export class ArDropdownComponent<T = unknown> implements ControlValueAccessor {
  @Input() options: readonly T[] = [];
  @Input() placeholder = 'Select an option';
  @Input() label = '';
  @Input() labelKey = 'name';
  @Input() disabled = false;
  @Input() value: T | null = null;
  @Input() compareWith: (a: T | null, b: T | null) => boolean = Object.is;
  @Input() optionDisabled: (option: T) => boolean = () => false;
  @Input() closeOnSelect = true;
  @Input() selectedTemplate?: TemplateRef<unknown>;
  @Input() optionTemplate?: TemplateRef<ArDropdownOptionContext<T>>;
  @ContentChild('optionTemplate', { read: TemplateRef }) projectedOption?: TemplateRef<ArDropdownOptionContext<T>>;
  @ContentChild('selectedTemplate', { read: TemplateRef }) projectedSelected?: TemplateRef<unknown>;
  @Output() valueChange = new EventEmitter<T | null>();
  @Output() selectionChanged = new EventEmitter<T>();
  @Output() opened = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('trigger', { read: ElementRef }) trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('panel', { read: ElementRef }) panel?: ElementRef<HTMLElement>;
  isOpen = false;
  activeIndex = -1;
  private change: (value: T | null) => void = () => {};
  private touched: () => void = () => {};
  constructor(private host: ElementRef<HTMLElement>) {}
  display(option: T | null): string {
    if (option == null) return this.label || this.placeholder;
    if (typeof option === 'object') {
      const label = (option as Record<string, unknown>)[this.labelKey];
      return label == null ? String(option) : String(label);
    }
    return String(option);
  }
  context(option: T, index: number): ArDropdownOptionContext<T> {
    return { $implicit: option, index, selected: this.compareWith(this.value, option), select: () => this.select(option) };
  }
  open(): void {
    if (this.disabled || this.isOpen) return;
    this.isOpen = true;
    this.activeIndex = this.options.findIndex(option => this.compareWith(this.value, option) && !this.optionDisabled(option));
    if (this.activeIndex < 0) this.activeIndex = this.options.findIndex(option => !this.optionDisabled(option));
    this.opened.emit();
  }
  close(restoreFocus = false): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.closed.emit(); this.touched();
    if (restoreFocus) this.trigger?.nativeElement.focus();
  }
  toggle(): void { if (this.isOpen) this.close(); else this.open(); }
  select(option: T): void {
    if (this.disabled || this.optionDisabled(option)) return;
    this.value = option; this.change(option); this.valueChange.emit(option); this.selectionChanged.emit(option);
    if (this.closeOnSelect) this.close(true);
  }
  @HostListener('document:click', ['$event'])
  outside(event: MouseEvent): void { if (this.isOpen && !event.composedPath().includes(this.host.nativeElement)) this.close(); }
  @HostListener('focusout', ['$event'])
  focusOut(event: FocusEvent): void {
    if (event.relatedTarget instanceof Node && this.host.nativeElement.contains(event.relatedTarget)) return;
    this.touched();
    if (this.isOpen) this.close();
  }
  key(event: KeyboardEvent): void {
    if (this.disabled) return;
    if (event.key === 'Escape' && this.isOpen) { event.preventDefault(); this.close(true); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.isOpen) { this.open(); return; }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      for (let i = 1; i <= this.options.length; i++) {
        const next = (this.activeIndex + step * i + this.options.length) % this.options.length;
        if (!this.optionDisabled(this.options[next])) { this.activeIndex = next; break; }
      }
      this.panel?.nativeElement.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    } else if (this.isOpen && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      if (this.activeIndex >= 0) this.select(this.options[this.activeIndex]);
    }
  }
  writeValue(value: T | null): void { this.value = value; }
  registerOnChange(fn: (value: T | null) => void): void { this.change = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; if (disabled) this.close(); }
}
