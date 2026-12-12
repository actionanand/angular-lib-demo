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
