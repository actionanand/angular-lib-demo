import { DemoArrowVisibilityComponent } from './pages/popover-demo/popover-demo.component';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness, RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { routes } from './app.routes';

@Component({
    template: '<p>Home route</p>'
})
class TestHomeComponent {}

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection()],
    imports: [
        RouterTestingModule.withRoutes([{ path: '', component: TestHomeComponent }]),
        TestHomeComponent,
        AppComponent
    ],
}).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the home route after navigation', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Home route');
  });

  it('should render the router outlet', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });
});

describe('lazy demo routes', () => {
  it('activates the standalone Select page through the real router', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter(routes)] });
    const harness = await RouterTestingHarness.create('/select');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Select Library');
    expect(harness.routeNativeElement?.textContent).toContain('Select item #42');
  });
});

describe('Popover demo arrow model', () => {
  it('accepts an input update and emits one synchronous change from its checkbox', () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(DemoArrowVisibilityComponent);
    const emitted = jasmine.createSpy('visibleChange');
    fixture.componentInstance.visible.subscribe(emitted);
    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    const checkbox = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(checkbox.checked).toBeFalse();
    expect(emitted).not.toHaveBeenCalled();
    checkbox.click();
    expect(fixture.componentInstance.visible()).toBeTrue();
    expect(emitted).toHaveBeenCalledOnceWith(true);
  });
});
