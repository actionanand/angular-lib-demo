import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { InputModule } from '../input.module';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

@Component({
    template: '<ng-ar-input><input type="email" [formControl]="email"></ng-ar-input>',
    standalone: true,
    imports: [InputModule, ReactiveFormsModule]
})
class TestHostComponent {
  email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
}

describe('InputComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [InputModule, ReactiveFormsModule, TestHostComponent],
    providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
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
