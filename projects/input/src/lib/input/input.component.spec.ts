import { provideSvgIcons } from '@ng-ar/svg-icon';
import { InputComponent } from './input.component';
import { InputRefDirective } from '../directives/input-ref.directive';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

@Component({
    template: '<ng-ar-input>@if (showInput) { <input type="email" [formControl]="email"> }</ng-ar-input>',
    imports: [InputComponent, InputRefDirective, ReactiveFormsModule]
})
class TestHostComponent {
  showInput = true;
  email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
}

describe('InputComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [InputComponent, InputRefDirective, ReactiveFormsModule, TestHostComponent],
    providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting(), provideSvgIcons()]
}).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('tracks projected input changes and keeps focus styling in sync', () => {
    const wrapper = fixture.debugElement.query(By.directive(InputComponent));
    const component = wrapper.componentInstance as InputComponent;
    const input = wrapper.nativeElement.querySelector('input') as HTMLInputElement;
    expect(component.inputEl()).toBeDefined();
    input.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(wrapper.nativeElement.classList.contains('input-focus')).toBeTrue();

    fixture.componentInstance.showInput = false;
    fixture.detectChanges();
    expect(component.inputEl()).toBeUndefined();
    expect(wrapper.nativeElement.classList.contains('input-focus')).toBeFalse();
    fixture.componentInstance.showInput = true;
    fixture.detectChanges();
    expect(component.inputEl()).toBeDefined();
  });

  it('should project an input and preserve reactive form validation', () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('ng-ar-input input');
    const control = fixture.componentInstance.email;
    expect(control.hasError('required')).toBeTrue();

    input.value = 'invalid';
    input.dispatchEvent(new Event('input'));
    expect(control.hasError('email')).toBeTrue();

    input.value = 'valid@example.test';
    input.dispatchEvent(new Event('input'));
    expect(control.valid).toBeTrue();
  });
});
