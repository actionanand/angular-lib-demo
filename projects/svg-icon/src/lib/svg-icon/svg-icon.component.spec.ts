import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSvgIcons, SvgIconModule } from '../svg-icon.module';
import { SvgIconComponent } from './svg-icon.component';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

describe('SvgIconComponent', () => {
  let component: SvgIconComponent;
  let fixture: ComponentFixture<SvgIconComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [SvgIconModule.forRoot()],
    providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]
})
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(SvgIconComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('standalone SVG icon providers', () => {
  it('shares a registry and fetches the same icon once', () => {
    TestBed.configureTestingModule({
      imports: [SvgIconComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideSvgIcons()]
    });
    const first = TestBed.createComponent(SvgIconComponent);
    const second = TestBed.createComponent(SvgIconComponent);
    for (const fixture of [first, second]) {
      fixture.componentRef.setInput('src', '/shared.svg');
      fixture.detectChanges();
    }
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/shared.svg').flush('<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>');
    expect(first.nativeElement.querySelector('circle')).not.toBeNull();
    expect(second.nativeElement.querySelector('circle')).not.toBeNull();
    http.verify();
  });
});
