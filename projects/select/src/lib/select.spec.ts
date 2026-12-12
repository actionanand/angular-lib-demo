import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ArSelectComponent } from './select.component';
describe('ArSelect', () => {
  it('keeps form writes silent and emits programmatic selection synchronously', () => {
    const fixture = TestBed.createComponent(ArSelectComponent);
    const select = fixture.componentInstance;
    const changed = jasmine.createSpy('form change');
    const selected = jasmine.createSpy('select change');
    select.options = ['A', 'B'];
    select.registerOnChange(changed);
    select.selectChange.subscribe(selected);
    select.writeValue('A');
    expect(select.value).toBe('A');
    expect(changed).not.toHaveBeenCalled();
    expect(selected).not.toHaveBeenCalled();
    select.select('B');
    expect(select.value).toBe('B');
    expect(changed).toHaveBeenCalledOnceWith('B');
    expect(selected).toHaveBeenCalledOnceWith('B');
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
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ArSelectComponent);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('.ar-select-trigger') as HTMLButtonElement;
    expect(trigger.disabled).toBeFalse();

    fixture.componentInstance.setDisabledState(true);
    await fixture.whenStable();
    expect(trigger.disabled).toBeTrue();

    fixture.componentInstance.setDisabledState(false);
    await fixture.whenStable();
    expect(trigger.disabled).toBeFalse();
  });
});
