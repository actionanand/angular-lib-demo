import { vi } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArToggleComponent, ArToggleButtonComponent, ArToggleOnComponent, ArToggleOffComponent } from './toggle';
@Component({
    template: '<ng-ar-toggle [formControl]="control" [compound]="true"><ng-ar-toggle-button></ng-ar-toggle-button><div><ng-ar-toggle-on>Enabled</ng-ar-toggle-on><ng-ar-toggle-off>Disabled</ng-ar-toggle-off></div></ng-ar-toggle>',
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
