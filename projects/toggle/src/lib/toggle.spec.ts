import { vi } from 'vitest';
import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { disabled, form, FormField, readonly as readonlyField } from '@angular/forms/signals';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent } from './toggle';
@Component({
    template: '<ng-ar-toggle [formControl]="control" [compound]="true"><ng-ar-toggle-button></ng-ar-toggle-button><div><ng-ar-toggle-on>Enabled</ng-ar-toggle-on><ng-ar-toggle-off>Disabled</ng-ar-toggle-off></div></ng-ar-toggle>',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ReactiveFormsModule]
})
class Host { control = new FormControl(false,{nonNullable:true}); }
describe('ArToggle', () => {
  it('preserves synchronous public writes and emits only user changes', () => {
    const fixture = TestBed.createComponent(ArToggleComponent);
    const toggle = fixture.componentInstance;
    const changed = vi.fn().mockName('onChange');
    const formChanged = vi.fn().mockName('formChange');
    toggle.onChange.subscribe(changed);
    toggle.registerOnChange(formChanged);

    toggle.on = true;
    expect(toggle.on).toBe(true);
    toggle.writeValue(null);
    expect(toggle.on).toBe(false);
    expect(changed).not.toHaveBeenCalled();
    expect(formChanged).not.toHaveBeenCalled();

    toggle.setOnState(true);
    toggle.setOnState(true);
    toggle.setDisabledState(true);
    toggle.toggle();
    expect(toggle.on).toBe(true);
    expect(changed.mock.calls).toEqual([[true]]);
    expect(formChanged.mock.calls).toEqual([[true]]);
  });
  it('updates nested content and forms, and disables the switch', () => {
    TestBed.configureTestingModule({ imports: [ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent, ReactiveFormsModule, Host] });
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(fixture.nativeElement.textContent).toContain('Disabled');
    button.click(); fixture.detectChanges();
    expect(fixture.componentInstance.control.value).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Enabled');
    fixture.componentInstance.control.disable(); fixture.detectChanges();
    expect(button.disabled).toBe(true);
    fixture.componentInstance.control.enable();
    fixture.componentInstance.control.reset();
    fixture.detectChanges();
    expect(button.getAttribute('aria-checked')).toBe('false');
  });
});

@Component({
  imports: [ArToggleComponent, FormField],
  template: '<ng-ar-toggle [formField]="fields.enabled" label="Preference" />',
})
class SignalFormHost {
  readonly state = signal({ enabled: false });
  readonly locked = signal(false);
  readonly unavailable = signal(false);
  readonly fields = form(this.state, path => {
    disabled(path.enabled, () => this.unavailable());
    readonlyField(path.enabled, () => this.locked());
  });
}

it('binds a native Signal Forms checkbox model and respects reset, touched, readonly and disabled state', async () => {
  const fixture = TestBed.createComponent(SignalFormHost);
  await fixture.whenStable();
  const host = fixture.componentInstance;
  const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
  button.click();
  await fixture.whenStable();
  expect(host.state().enabled).toBe(true);
  expect(host.fields.enabled().dirty()).toBe(true);
  button.dispatchEvent(new FocusEvent('blur'));
  await fixture.whenStable();
  expect(host.fields.enabled().touched()).toBe(true);

  host.fields.enabled().reset(false);
  await fixture.whenStable();
  expect(button.getAttribute('aria-checked')).toBe('false');

  host.locked.set(true);
  await fixture.whenStable();
  button.click();
  expect(host.state().enabled).toBe(false);
  expect(button.getAttribute('aria-readonly')).toBe('true');

  host.unavailable.set(true);
  await fixture.whenStable();
  expect(button.disabled).toBe(true);
});


it('preserves the on alias and reserves onChange for user interaction', async () => {
  const fixture = TestBed.createComponent(ArToggleComponent);
  const observed: boolean[] = [];
  fixture.componentInstance.onChange.subscribe(value => observed.push(value));
  fixture.componentRef.setInput('on', true);
  await fixture.whenStable();
  expect(fixture.componentInstance.checked()).toBe(true);
  fixture.componentInstance.writeValue(false);
  expect(observed).toEqual([]);
  fixture.componentInstance.toggle();
  expect(observed).toEqual([true]);
});
