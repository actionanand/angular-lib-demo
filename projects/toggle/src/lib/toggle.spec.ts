import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArToggleModule } from './toggle.module';
@Component({
    template: '<ng-ar-toggle [formControl]="control" [compound]="true"><ng-ar-toggle-button></ng-ar-toggle-button><div><ng-ar-toggle-on>Enabled</ng-ar-toggle-on><ng-ar-toggle-off>Disabled</ng-ar-toggle-off></div></ng-ar-toggle>',
    standalone: true,
    imports: [ArToggleModule, ReactiveFormsModule]
})
class Host { control = new FormControl(false,{nonNullable:true}); }
describe('ArToggle', () => {
  it('updates nested content and forms, and disables the switch', () => {
    TestBed.configureTestingModule({ imports: [ArToggleModule, ReactiveFormsModule, Host] });
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(fixture.nativeElement.textContent).toContain('Disabled');
    button.click(); fixture.detectChanges();
    expect(fixture.componentInstance.control.value).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Enabled');
    fixture.componentInstance.control.disable(); fixture.detectChanges();
    expect(button.disabled).toBeTrue();
  });
});
