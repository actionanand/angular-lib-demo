import { form, FormField } from '@angular/forms/signals';
import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { ArDropdownComponent } from './dropdown.component';
@Component({
    template: '<button class="add-option" (click)="$event.stopPropagation(); options.push(\'D\')">Add option</button><ng-ar-dropdown [options]="options" [formControl]="control" [optionDisabled]="disabled"><ng-template #optionTemplate let-item>Custom {{ item }}</ng-template></ng-ar-dropdown>',
    imports: [ArDropdownComponent, ReactiveFormsModule]
})
class Host {
  options = ['A','B','C'];
  control = new FormControl<string | null>(null);
  disabled = (value:string) => value === 'B';
  private readonly dropdownQuery = viewChild.required<ArDropdownComponent<string>>(ArDropdownComponent);
  get dropdown(): ArDropdownComponent<string> { return this.dropdownQuery(); }
}
describe('ArDropdown', () => {
  it('renders custom options, skips disabled values and updates the form', async () => {
    TestBed.configureTestingModule({ imports: [ArDropdownComponent, ReactiveFormsModule, Host] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const host = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    host.dropdown.open();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Custom A');
    element.querySelector<HTMLButtonElement>('.add-option')?.click();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Custom D');
    host.dropdown.select('B'); expect(host.control.value).toBeNull();
    host.dropdown.select('C'); fixture.detectChanges();
    expect(host.control.value).toBe('C');
    expect(host.dropdown.isOpen).toBe(false);
  });

  it('keeps the panel open when focus moves from the trigger to an option', () => {
    TestBed.configureTestingModule({ imports: [ArDropdownComponent, ReactiveFormsModule, Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const trigger = element.querySelector<HTMLButtonElement>('.ar-dropdown-trigger')!;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();

    const option = element.querySelector<HTMLElement>('.ar-dropdown-option')!;
    option.focus();
    expect(document.activeElement).toBe(option);
    expect(fixture.componentInstance.dropdown.isOpen).toBe(true);

    option.click();
    expect(fixture.componentInstance.control.value).toBe('A');
    expect(document.activeElement).toBe(trigger);
  });

  it('retains distinct option elements for duplicate values after reordering', async () => {
    const fixture = TestBed.createComponent(ArDropdownComponent);
    const dropdown = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    dropdown.options = ['A', 'A', 'B'];
    dropdown.open();
    await fixture.whenStable();
    const options = () => Array.from(element.querySelectorAll<HTMLElement>('.ar-dropdown-option'));
    const [first, second] = options();
    expect(first).not.toBe(second);
    second.focus();

    dropdown.options = ['B', 'A', 'A'];
    await fixture.whenStable();
    expect(options()[1]).toBe(first);
    expect(options()[2]).toBe(second);
    expect(document.activeElement).toBe(second);
  });
});

describe('ArDropdownComponent with zoneless scheduling', () => {
  it('renders imperative options replacements and explicitly reassigned mutable options', async () => {
    const fixture = TestBed.createComponent(ArDropdownComponent<string>);
    const dropdown = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    const rows = () => Array.from(element.querySelectorAll('.ar-dropdown-option'), row => row.textContent?.trim());
    dropdown.options = ['Original'];
    dropdown.open();
    await fixture.whenStable();
    expect(rows()).toEqual(['Original']);

    const replacement = ['Replacement'];
    dropdown.options = replacement;
    await fixture.whenStable();
    expect(rows()).toEqual(['Replacement']);

    replacement.push('In place');
    await fixture.whenStable();
    expect(rows()).toEqual(['Replacement']);

    dropdown.options = replacement;
    await fixture.whenStable();
    expect(rows()).toEqual(['Replacement', 'In place']);
  });

  it('renders programmatic forms disabled state', async () => {
    const fixture = TestBed.createComponent(ArDropdownComponent);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('.ar-dropdown-trigger') as HTMLButtonElement;
    expect(trigger.disabled).toBe(false);

    fixture.componentInstance.setDisabledState(true);
    await fixture.whenStable();
    expect(trigger.disabled).toBe(true);

    fixture.componentInstance.setDisabledState(false);
    await fixture.whenStable();
    expect(trigger.disabled).toBe(false);
  });
});

@Component({
  imports: [ArDropdownComponent, FormField],
  template: `<ng-ar-dropdown [formField]="fields.selected" [options]="['A', 'B']" />`,
})
class SignalFormHost {
  readonly state = signal({ selected: '' });
  readonly fields = form(this.state);
}

it('binds the existing value accessor to Signal Forms and resets the displayed selection', async () => {
  const fixture = TestBed.createComponent(SignalFormHost);
  await fixture.whenStable();
  const trigger = fixture.nativeElement.querySelector('.ar-dropdown-trigger') as HTMLButtonElement;
  trigger.click();
  await fixture.whenStable();
  const content = fixture.nativeElement as HTMLElement;
  content.querySelector<HTMLElement>('.ar-dropdown-option')!.click();
  await fixture.whenStable();
  expect(fixture.componentInstance.state().selected).toBe('A');
  fixture.componentInstance.fields.selected().reset('');
  await fixture.whenStable();
  expect(fixture.componentInstance.state().selected).toBe('');
  expect(trigger.textContent).not.toContain('A');
});


it('retains form and presentation input aliases and silent programmatic writes', async () => {
  const fixture = TestBed.createComponent(ArDropdownComponent);
  const control = fixture.componentInstance;
  const observed: unknown[] = [];
  control.valueChange.subscribe(value => observed.push(value));
  fixture.componentRef.setInput('options', ['First', 'Second']);
  fixture.componentRef.setInput('value', 'Second');
  fixture.componentRef.setInput('disabled', true);

  await fixture.whenStable();
  expect(control.options).toEqual(['First', 'Second']);
  expect(control.value).toBe('Second');
  expect(control.disabled).toBe(true);

  control.writeValue('First');
  control.setDisabledState(false);
  expect(control.value).toBe('First');
  expect(control.disabled).toBe(false);
  expect(observed).toEqual([]);
});
