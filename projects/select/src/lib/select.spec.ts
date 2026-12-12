import { form, FormField } from '@angular/forms/signals';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, signal } from '@angular/core';
import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ArSelectComponent } from './select.component';
describe('ArSelect', () => {
  it('keeps form writes silent and emits programmatic selection synchronously', () => {
    const fixture = TestBed.createComponent(ArSelectComponent);
    const select = fixture.componentInstance;
    const changed = vi.fn().mockName('form change');
    const selected = vi.fn().mockName('select change');
    select.options = ['A', 'B'];
    select.registerOnChange(changed);
    select.selectChange.subscribe(selected);
    select.writeValue('A');
    expect(select.value).toBe('A');
    expect(changed).not.toHaveBeenCalled();
    expect(selected).not.toHaveBeenCalled();
    select.select('B');
    expect(select.value).toBe('B');
    expect(changed.mock.calls).toEqual([['B']]);
    expect(selected.mock.calls).toEqual([['B']]);
  });

  it('searches 10000 options and supports single and multiple values', () => {
    TestBed.configureTestingModule({imports:[ArSelectComponent]});
    const fixture = TestBed.createComponent(ArSelectComponent);
    const select = fixture.componentInstance as ArSelectComponent<{id:number,label:string}>;
    select.options = Array.from({length:10000},(_,id)=>({id,label:'Item #'+id}));
    select.search('ITEM #9999');
    expect(select.filtered.length).toBe(1);
    select.select(select.filtered[0]);
    expect(select.value).toBe(9999);
    select.multiple = true; select.writeValue([]);
    select.select(select.options[1]); select.select(select.options[2]); select.select(select.options[1]);
    expect(select.value).toEqual([2]);
    select.clear(); expect(select.value).toEqual([]);
  });
});

describe('ArSelectComponent with zoneless scheduling', () => {
  it('renders programmatic forms disabled state', async () => {
    const fixture = TestBed.createComponent(ArSelectComponent);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('.ar-select-trigger') as HTMLButtonElement;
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
  imports: [ArSelectComponent, FormField],
  template: `<ng-ar-select [formField]="fields.selected" [options]="['A', 'B']" />`,
})
class SignalFormHost {
  readonly state = signal({ selected: '' });
  readonly fields = form(this.state);
}

it('binds the existing value accessor to Signal Forms and resets the displayed selection', async () => {
  const fixture = TestBed.createComponent(SignalFormHost);
  await fixture.whenStable();
  const trigger = fixture.nativeElement.querySelector('.ar-select-trigger') as HTMLButtonElement;
  trigger.click();
  await fixture.whenStable();
  const content = TestBed.inject(OverlayContainer).getContainerElement();
  content.querySelector<HTMLElement>('.ar-select-option')!.click();
  await fixture.whenStable();
  expect(fixture.componentInstance.state().selected).toBe('A');
  fixture.componentInstance.fields.selected().reset('');
  await fixture.whenStable();
  expect(fixture.componentInstance.state().selected).toBe('');
  expect(trigger.textContent).not.toContain('A');
});


it('retains form and presentation input aliases and silent programmatic writes', async () => {
  const fixture = TestBed.createComponent(ArSelectComponent);
  const control = fixture.componentInstance;
  const observed: unknown[] = [];
  control.valueChange.subscribe(value => observed.push(value));
  fixture.componentRef.setInput('options', ['First', 'Second']);
  fixture.componentRef.setInput('value', 'Second');
  fixture.componentRef.setInput('disabled', true);
  fixture.componentRef.setInput('itemSize', 28);
  fixture.componentRef.setInput('visibleOptions', 3);
  await fixture.whenStable();
  expect(control.options).toEqual(['First', 'Second']);
  expect(control.value).toBe('Second');
  expect(control.disabled).toBe(true);
  expect([control.itemSize, control.visibleOptions, control.filtered.length]).toEqual([28, 3, 2]);
  control.writeValue('First');
  control.setDisabledState(false);
  expect(control.value).toBe('First');
  expect(control.disabled).toBe(false);
  expect(observed).toEqual([]);
});
