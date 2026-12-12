import { Component, OnChanges, SimpleChanges, contentChild, input, output, viewChild, forwardRef, TemplateRef, computed, linkedSignal, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll, CdkVirtualForOf } from '@angular/cdk/scrolling';
import { CdkOverlayOrigin, CdkConnectedOverlay } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';

export interface ArSelectOptionContext<T> { $implicit: T; index: number; selected: boolean; }
@Component({
    selector: 'ng-ar-select',
    templateUrl: './select.component.html',
    styleUrls: ['./select.component.scss'],
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ArSelectComponent), multi: true }],
    imports: [CdkOverlayOrigin, NgTemplateOutlet, CdkConnectedOverlay, CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll, CdkVirtualForOf]
})
export class ArSelectComponent<T = unknown> implements OnChanges, ControlValueAccessor {
  readonly optionsInput = input<readonly T[]>([], { alias: 'options' });
  private readonly items = linkedSignal(() => this.optionsInput() || []);
  set options(value: readonly T[]) { this.items.set(value || []); this.refresh(); }
  get options(): readonly T[] { return this.items(); }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['optionsInput']) this.refresh();
  }
  readonly labelKey = input('label');
  readonly idKey = input('id');
  readonly placeholder = input('Select...');
  readonly searchPlaceholder = input('Search...');
  readonly multipleInput = input(false, { alias: 'multiple' });
  private readonly multipleState = linkedSignal(() => this.multipleInput());
  get multiple(): boolean { return this.multipleState(); }
  set multiple(value: boolean) { this.multipleState.set(value); }
  readonly disabledInput = input<boolean>(false, { alias: 'disabled' });
  private readonly disabledState = linkedSignal(() => this.disabledInput());
  get disabled(): boolean { return this.disabledState(); }
  set disabled(value: boolean) { this.disabledState.set(value); }
  readonly itemSizeInput = input<number>(36, { alias: 'itemSize' });
  private readonly itemSizeState = linkedSignal(() => this.itemSizeInput());
  get itemSize(): number { return this.itemSizeState(); }
  set itemSize(value: number) { this.itemSizeState.set(value); }
  readonly visibleOptionsInput = input<number>(6, { alias: 'visibleOptions' });
  private readonly visibleOptionsState = linkedSignal(() => this.visibleOptionsInput());
  get visibleOptions(): number { return this.visibleOptionsState(); }
  set visibleOptions(value: number) { this.visibleOptionsState.set(value); }
  readonly optionDisabled = input<(option: T) => boolean>(() => false);
  readonly searchFn = input<(option: T, query: string) => boolean>();
  readonly optionTemplate = input<TemplateRef<ArSelectOptionContext<T>>>();
  readonly projectedOption = contentChild<unknown, TemplateRef<ArSelectOptionContext<T>>>('optionTemplate', { read: TemplateRef });
  readonly selectedTemplate = input<TemplateRef<unknown>>();
  readonly valueInput = input<unknown>(null, { alias: 'value' });
  private readonly valueState = linkedSignal(() => this.valueInput());
  get value(): unknown { return this.valueState(); }
  set value(value: unknown) { this.valueState.set(value); }
  readonly valueChange = output<unknown>();
  readonly selectChange = output<unknown>();
  readonly opened = output<void>();
  readonly closed = output<void>();
  readonly viewport = viewChild(CdkVirtualScrollViewport);
  private readonly isOpenState = signal<boolean>(false);
  get isOpen(): boolean { return this.isOpenState(); }
  set isOpen(value: boolean) { this.isOpenState.set(value); }
  private readonly queryState = signal<string>('');
  get query(): string { return this.queryState(); }
  set query(value: string) { this.queryState.set(value); }
  private readonly filteredState = signal<readonly T[]>([]);
  get filtered(): readonly T[] { return this.filteredState(); }
  set filtered(value: readonly T[]) { this.filteredState.set(value); }
  private readonly activeIndexState = signal<number>(-1);
  get activeIndex(): number { return this.activeIndexState(); }
  set activeIndex(value: number) { this.activeIndexState.set(value); }
  protected readonly viewportHeight = computed(() => Math.min(this.filtered.length, this.visibleOptions) * this.itemSize);

  private change: (value: unknown) => void = () => {};
  private touched: () => void = () => {};
  id(option: T): unknown {
    if (option !== null && typeof option === 'object') return (option as Record<string, unknown>)[this.idKey()] ?? option;
    return option;
  }
  display(option: T): string {
    if (option != null && typeof option === 'object') return String((option as Record<string, unknown>)[this.labelKey()] ?? option);
    return String(option);
  }
  get selectedOptions(): T[] { return this.options.filter(item => this.isSelected(item)); }
  get label(): string { return this.selectedOptions.map(item => this.display(item)).join(', ') || this.placeholder(); }
  isSelected(item: T): boolean {
    const id = this.id(item);
    return this.multiple ? Array.isArray(this.value) && this.value.some(v => Object.is(v, id)) : Object.is(this.value, id);
  }
  refresh(): void {
    const q = this.query.trim().toLocaleLowerCase();
    const search = this.searchFn();
    this.filtered = q ? this.items().filter(item => search ? search(item, this.query) : this.display(item).toLocaleLowerCase().includes(q)) : this.items();
    this.activeIndex = this.filtered.findIndex(item => !this.optionDisabled()(item));
    this.viewport()?.scrollToIndex(0);
  }
  search(query: string): void { this.query = query; this.refresh(); }
  open(): void {
    if (this.disabled || this.isOpen) return;
    this.isOpen = true; this.refresh(); this.opened.emit();
  }
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.query = ''; this.refresh(); this.touched(); this.closed.emit();
  }
  toggle(): void { if (this.isOpen) this.close(); else this.open(); }
  select(item: T): void {
    if (this.disabled || this.optionDisabled()(item)) return;
    const id = this.id(item);
    if (this.multiple) {
      const current = Array.isArray(this.value) ? this.value : [];
      this.emit(this.isSelected(item) ? current.filter(v => !Object.is(v, id)) : [...current, id]);
    } else { this.emit(id); this.close(); }
  }
  clear(): void { if (!this.disabled) this.emit(this.multiple ? [] : null); }
  private emit(value: unknown): void { this.value = value; this.change(value); this.valueChange.emit(value); this.selectChange.emit(value); }
  key(event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.preventDefault(); this.close(); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.isOpen) { this.open(); return; }
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      for (let i = 1; i <= this.filtered.length; i++) {
        const index = (this.activeIndex + i * delta + this.filtered.length) % this.filtered.length;
        if (!this.optionDisabled()(this.filtered[index])) { this.activeIndex = index; this.viewport()?.scrollToIndex(index); break; }
      }
    }
    if (event.key === 'Enter' && this.isOpen) {
      event.preventDefault();
      if (this.activeIndex >= 0) this.select(this.filtered[this.activeIndex]);
    }
  }
  trackBy = (_index: number, item: T): unknown => this.id(item);
  writeValue(value: unknown): void { this.value = value; }
  registerOnChange(fn: (value: unknown) => void): void { this.change = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; if (disabled) this.close(); }
}
