import { provideZonelessChangeDetection } from '@angular/core';
import { Component, ViewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { ArDropdownComponent } from './dropdown.component';
@Component({
    template: '<ng-ar-dropdown [options]="options" [formControl]="control" [optionDisabled]="disabled"><ng-template #optionTemplate let-item>Custom {{ item }}</ng-template></ng-ar-dropdown>',
    imports: [ArDropdownComponent, ReactiveFormsModule]
})
class Host {
  options = ['A','B','C'];
  control = new FormControl<string | null>(null);
  disabled = (value:string) => value === 'B';
  @ViewChild(ArDropdownComponent) dropdown!: ArDropdownComponent<string>;
}
describe('ArDropdown', () => {
  it('renders custom options, skips disabled values and updates the form', () => {
    TestBed.configureTestingModule({ imports: [ArDropdownComponent, ReactiveFormsModule, Host] });
    const fixture = TestBed.createComponent(Host); fixture.detectChanges();
    const host = fixture.componentInstance;
    host.dropdown.open(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Custom A');
    host.dropdown.select('B'); expect(host.control.value).toBeNull();
    host.dropdown.select('C'); fixture.detectChanges();
    expect(host.control.value).toBe('C');
    expect(host.dropdown.isOpen).toBeFalse();
  });

  it('keeps the panel open when focus moves from the trigger to an option', () => {
    TestBed.configureTestingModule({ imports: [ArDropdownComponent, ReactiveFormsModule, Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const trigger = element.querySelector<HTMLButtonElement>('.ar-dropdown-trigger')!;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();

    const option = element.querySelector<HTMLElement>('.ar-dropdown-option')!;
    option.focus();
    expect(document.activeElement).toBe(option);
    expect(fixture.componentInstance.dropdown.isOpen).toBeTrue();

    option.click();
    expect(fixture.componentInstance.control.value).toBe('A');
    expect(document.activeElement).toBe(trigger);
  });

  it('retains distinct option elements for duplicate values after reordering', () => {
    const fixture = TestBed.createComponent(ArDropdownComponent);
    const dropdown = fixture.componentInstance;
    const element: HTMLElement = fixture.nativeElement;
    dropdown.options = ['A', 'A', 'B'];
    dropdown.open();
    fixture.detectChanges();
    const options = () => Array.from(element.querySelectorAll<HTMLElement>('.ar-dropdown-option'));
    const [first, second] = options();
    expect(first).not.toBe(second);
    second.focus();

    dropdown.options = ['B', 'A', 'A'];
    fixture.detectChanges();
    expect(options()[1]).toBe(first);
    expect(options()[2]).toBe(second);
    expect(document.activeElement).toBe(second);
  });
});

describe('ArDropdownComponent with zoneless scheduling', () => {
  it('renders programmatic forms disabled state', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(ArDropdownComponent);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('.ar-dropdown-trigger') as HTMLButtonElement;
    expect(trigger.disabled).toBeFalse();

    fixture.componentInstance.setDisabledState(true);
    await fixture.whenStable();
    expect(trigger.disabled).toBeTrue();

    fixture.componentInstance.setDisabledState(false);
    await fixture.whenStable();
    expect(trigger.disabled).toBeFalse();
  });
});
