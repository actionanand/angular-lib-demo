import { TestBed } from '@angular/core/testing';
import { ArSelectComponent } from './select.component';
import { ArSelectModule } from './select.module';
describe('ArSelect', () => {
  it('searches 10000 options and supports single and multiple values', () => {
    TestBed.configureTestingModule({imports:[ArSelectModule]});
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
