import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BgSvgComponent } from './bg-svg.component';

describe('BgSvgComponent', () => {
  let component: BgSvgComponent;
  let fixture: ComponentFixture<BgSvgComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [BgSvgComponent]
})
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(BgSvgComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
