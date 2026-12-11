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

  it('recomputes the background when standalone inputs change', () => {
    fixture.componentRef.setInput('imgPath', 'assets/first.svg');
    fixture.componentRef.setInput('isFixed', false);
    fixture.detectChanges();
    const background: HTMLElement = fixture.nativeElement.querySelector('div');
    expect(background.style.backgroundImage).toContain('first.svg');
    expect(background.style.backgroundAttachment).toBe('scroll');

    component.imgPath = 'assets/second.svg';
    component.isFixed = true;
    component.isRepeat = true;
    fixture.detectChanges();
    expect(background.style.backgroundImage).toContain('second.svg');
    expect(background.style.backgroundAttachment).toBe('fixed');
    expect(background.style.backgroundRepeat).toBe('repeat');
  });
});
