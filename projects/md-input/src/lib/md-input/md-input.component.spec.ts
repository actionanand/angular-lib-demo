import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { MdInputModule } from '../md-input.module';

@Component({
    template: '<ng-ar-md-input><input type="email" [formControl]="email"></ng-ar-md-input>',
    standalone: true,
    imports: [MdInputModule, ReactiveFormsModule]
})
class TestHostComponent {
  email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
}

describe('MdInputComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [MdInputModule, ReactiveFormsModule, TestHostComponent]
}).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('should project an input and preserve reactive form validation', () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('ng-ar-md-input input');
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
