import { provideSvgIcons } from '@ng-ar/svg-icon';
import { InputComponent } from './input.component';
import { InputRefDirective } from '../directives/input-ref.directive';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

@Component({
    template: '<ng-ar-input>@if (showInput()) { <input type="email" [formControl]="email"> }</ng-ar-input>',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [InputComponent, InputRefDirective, ReactiveFormsModule]
})
class TestHostComponent {
  readonly showInput = signal(true);
  email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
}

describe('InputComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [InputComponent, InputRefDirective, ReactiveFormsModule, TestHostComponent],
    providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting(), provideSvgIcons()]
}).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('tracks projected input changes and keeps focus styling in sync', async () => {
    const wrapper = fixture.debugElement.query(By.directive(InputComponent));
    const component = wrapper.componentInstance as InputComponent;
    const input = wrapper.nativeElement.querySelector('input') as HTMLInputElement;
    expect(component.inputEl()).toBeDefined();
    input.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(wrapper.nativeElement.classList.contains('input-focus')).toBe(true);

    fixture.componentInstance.showInput.set(false);
    await fixture.whenStable();
    expect(component.inputEl()).toBeUndefined();
    expect(wrapper.nativeElement.classList.contains('input-focus')).toBe(false);
    fixture.componentInstance.showInput.set(true);
    await fixture.whenStable();
    expect(component.inputEl()).toBeDefined();
  });

  it('should project an input and preserve reactive form validation', () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('ng-ar-input input');
    const control = fixture.componentInstance.email;
    expect(control.hasError('required')).toBe(true);

    input.value = 'invalid';
    input.dispatchEvent(new Event('input'));
    expect(control.hasError('email')).toBe(true);

    input.value = 'valid@example.test';
    input.dispatchEvent(new Event('input'));
    expect(control.valid).toBe(true);
  });
});
