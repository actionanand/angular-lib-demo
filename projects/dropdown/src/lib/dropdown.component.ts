import { Component, contentChild, input, output, viewChild, linkedSignal, ElementRef, inject, forwardRef, TemplateRef, DoCheck, OnChanges, OnInit, SimpleChanges, signal, ChangeDetectorRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';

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
    host: { '(document:click)': 'outside($event)', '(focusout)': 'focusOut($event)' },
    imports: [NgTemplateOutlet]
})
export class ArDropdownComponent<T = unknown> implements ControlValueAccessor, DoCheck, OnChanges, OnInit {
  readonly optionsInput = input<readonly T[]>([], { alias: 'options' });
  private readonly optionsState = signal<readonly T[]>([]);
  declare options: readonly T[];

  constructor() {
    this.installOptionsAdapter(this.optionsState());
  }

  ngOnInit(): void {
    // Preserve class field overrides from subclasses of the published component.
    if (Object.getOwnPropertyDescriptor(this, 'options')?.writable) {
      this.installOptionsAdapter(this.options);
    }
  }

  private installOptionsAdapter(initial: readonly T[]): void {
    this.optionsState.set(initial);
    Object.defineProperty(this, 'options', {
      configurable: true,
      enumerable: true,
      get: (): readonly T[] => this.optionsState(),
      set: (value: readonly T[]) => {
        this.optionsState.set(value);
        this.changeDetector.markForCheck();
      },
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['optionsInput']) this.options = this.optionsInput();
  }

  readonly placeholder = input('Select an option');
  readonly label = input('');
  readonly labelKey = input('name');
  readonly disabledInput = input<boolean>(false, { alias: 'disabled' });
  private readonly disabledState = linkedSignal(() => this.disabledInput());
  get disabled(): boolean { return this.disabledState(); }
  set disabled(value: boolean) { this.disabledState.set(value); }
  readonly valueInput = input<T | null>(null, { alias: 'value' });
  private readonly valueState = linkedSignal(() => this.valueInput());
  get value(): T | null { return this.valueState(); }
  set value(value: T | null) { this.valueState.set(value); }
  readonly compareWith = input<(a: T | null, b: T | null) => boolean>(Object.is);
  readonly optionDisabled = input<(option: T) => boolean>(() => false);
  readonly closeOnSelect = input(true);
  readonly selectedTemplate = input<TemplateRef<unknown>>();
  readonly optionTemplate = input<TemplateRef<ArDropdownOptionContext<T>>>();
  readonly projectedOption = contentChild<unknown, TemplateRef<ArDropdownOptionContext<T>>>('optionTemplate', { read: TemplateRef });
  readonly projectedSelected = contentChild<unknown, TemplateRef<unknown>>('selectedTemplate', { read: TemplateRef });
  readonly valueChange = output<T | null>();
  readonly selectionChanged = output<T>();
  readonly opened = output<void>();
  readonly closed = output<void>();
  readonly trigger = viewChild<unknown, ElementRef<HTMLButtonElement>>('trigger', { read: ElementRef });
  readonly panel = viewChild<unknown, ElementRef<HTMLElement>>('panel', { read: ElementRef });
  private readonly isOpenState = signal<boolean>(false);
  get isOpen(): boolean { return this.isOpenState(); }
  set isOpen(value: boolean) { this.isOpenState.set(value); }
  private readonly activeIndexState = signal<number>(-1);
  get activeIndex(): number { return this.activeIndexState(); }
  set activeIndex(value: number) { this.activeIndexState.set(value); }
  private readonly changeDetector = inject(ChangeDetectorRef);
  private keysByOption = new Map<T, object[]>();
  protected optionRows: { option: T; key: object }[] = [];

  ngDoCheck(): void {
    if (this.optionRows.length === this.options.length
        && this.optionRows.every((row, index) => Object.is(row.option, this.options[index]))) {
      return;
    }

    // Give each occurrence its own key, including repeated primitive values.
    const next = new Map<T, object[]>();
    this.optionRows = Array.from(this.options, option => {
      const keys = next.get(option) ?? [];
      const key = this.keysByOption.get(option)?.[keys.length] ?? {};
      keys.push(key);
      next.set(option, keys);
      return { option, key };
    });
    this.keysByOption = next;
    this.changeDetector.markForCheck();
  }

  private change: (value: T | null) => void = () => {};
  private touched: () => void = () => {};
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  display(option: T | null): string {
    if (option == null) return this.label() || this.placeholder();
    if (typeof option === 'object') {
      const label = (option as Record<string, unknown>)[this.labelKey()];
      return label == null ? String(option) : String(label);
    }
    return String(option);
  }
  context(option: T, index: number): ArDropdownOptionContext<T> {
    return { $implicit: option, index, selected: this.compareWith()(this.value, option), select: () => this.select(option) };
  }
  open(): void {
    if (this.disabled || this.isOpen) return;
    this.isOpen = true;
    this.activeIndex = this.options.findIndex(option => this.compareWith()(this.value, option) && !this.optionDisabled()(option));
    if (this.activeIndex < 0) this.activeIndex = this.options.findIndex(option => !this.optionDisabled()(option));
    this.opened.emit();
  }
  close(restoreFocus = false): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.closed.emit(); this.touched();
    if (restoreFocus) this.trigger()?.nativeElement.focus();
  }
  toggle(): void { if (this.isOpen) this.close(); else this.open(); }
  select(option: T): void {
    if (this.disabled || this.optionDisabled()(option)) return;
    this.value = option; this.change(option); this.valueChange.emit(option); this.selectionChanged.emit(option);
    if (this.closeOnSelect()) this.close(true);
  }
  outside(event: MouseEvent): void { if (this.isOpen && !event.composedPath().includes(this.host.nativeElement)) this.close(); }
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
        if (!this.optionDisabled()(this.options[next])) { this.activeIndex = next; break; }
      }
      this.panel()?.nativeElement.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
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
