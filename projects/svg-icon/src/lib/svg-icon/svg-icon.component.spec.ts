import { vi } from 'vitest';
import { of } from 'rxjs';
import { SvgLoader } from '../services/svg-loader/svg-loader';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSvgIcons } from '../svg-icon.providers';
import { SvgIconComponent } from './svg-icon.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('SvgIconComponent', () => {
  let component: SvgIconComponent;
  let fixture: ComponentFixture<SvgIconComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [SvgIconComponent],
    providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting(), provideSvgIcons()]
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
  it('uses the configured loader through a shared registry without configuring HTTP', () => {
    const getSvg = vi.fn().mockName('getSvg').mockReturnValue(
      of('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>')
    );
    class CustomSvgLoader implements SvgLoader {
      getSvg(url: string) { return getSvg(url); }
    }
    TestBed.configureTestingModule({
      imports: [SvgIconComponent],
      providers: [provideSvgIcons({loader: {provide: SvgLoader, useClass: CustomSvgLoader}})]
    });
    for (let i = 0; i < 2; i++) {
      const fixture = TestBed.createComponent(SvgIconComponent);
      fixture.componentRef.setInput('src', '/custom.svg');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('rect')).not.toBeNull();
    }
    expect(getSvg.mock.calls).toEqual([['/custom.svg']]);
  });

  it('shares a registry and fetches the same icon once', () => {
    TestBed.configureTestingModule({
      imports: [SvgIconComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideSvgIcons()]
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

it('accepts the svgStyle alias, same-reference edits, units and programmatic replacement', async () => {
  TestBed.configureTestingModule({
    providers: [provideSvgIcons(), provideHttpClient(), provideHttpClientTesting()]
  });
  const fixture = TestBed.createComponent(SvgIconComponent);
  const styles = { 'width.px': 12 };
  fixture.componentRef.setInput('src', '/styled-icon.svg');
  fixture.componentRef.setInput('svgStyle', styles);
  await fixture.whenStable();
  TestBed.inject(HttpTestingController).expectOne('/styled-icon.svg').flush('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  await fixture.whenStable();
  const icon: unknown = fixture.nativeElement.querySelector('svg');
  if (!(icon instanceof SVGElement)) throw new Error('Expected a rendered SVG icon');
  expect(icon.style.width).toBe('12px');
  styles['width.px'] = 15;
  await fixture.whenStable();
  expect(icon.style.width).toBe('12px');
  fixture.componentRef.setInput('svgAriaLabel', 'Styled icon');
  await fixture.whenStable();
  expect(icon.style.width).toBe('15px');
  styles['width.px'] = 16;
  fixture.componentInstance.svgStyle = styles;
  await fixture.whenStable();
  expect(icon.style.width).toBe('16px');
  fixture.componentInstance.svgStyle = null;
  await fixture.whenStable();
  expect(icon.style.width).toBe('');
});
