import { Component, input, output } from '@angular/core';
import { LucideCheck, LucideEye, LucideEyeOff } from '@lucide/angular';

@Component({
  selector: 'ng-ar-backup-password-field',
  imports: [LucideEye, LucideEyeOff],
  template: `
    <label><span>{{ label() }}</span>
      <input [type]="visible() ? 'text' : 'password'" [attr.autocomplete]="autocomplete()"
        [value]="value()" (input)="changed.emit($event.target.value)" />
    </label>
    <button type="button" [attr.aria-label]="visibilityLabel()" [title]="visibilityLabel()" (click)="visibility.emit()">
      @if (visible()) { <svg lucideEyeOff aria-hidden="true"></svg> }
      @else { <svg lucideEye aria-hidden="true"></svg> }
    </button>`,
  styles: `
    :host { display:flex; align-items:end; gap:.5rem; min-width:0; margin-block:.75rem; }
    label { display:grid; gap:.3rem; flex:1; min-width:0; }
    span { font-size:.88rem; }
    input,button { box-sizing:border-box; min-height:44px; border:1px solid var(--ng-ar-ds-border,var(--ds-border,#dce4dc));
      color:inherit; background:var(--ng-ar-ds-surface,var(--ds-surface,#fff)); font:inherit; border-radius:.6rem; }
    input { width:100%; padding:.55rem .7rem; }
    button { display:grid; place-items:center; width:44px; flex:none; cursor:pointer; }
    :is(input,button):focus-visible { outline:2px solid var(--ng-ar-ds-primary,var(--ds-primary,#28684e)); outline-offset:2px; }
    svg { width:1.1rem; height:1.1rem; }`,
})
export class BackupPasswordField {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly visible = input(false);
  readonly autocomplete = input<'current-password' | 'new-password'>('current-password');
  readonly visibilityLabel = input.required<string>();
  readonly changed = output<string>();
  readonly visibility = output<void>();
}

@Component({
  selector: 'ng-ar-backup-password-rules',
  imports: [LucideCheck],
  template: `<ul class="rules" aria-live="polite">
    @for (rule of rules(); track rule.label) {
      <li [class.met]="rule.passed">
        @if (rule.passed) { <svg lucideCheck aria-hidden="true"></svg><span class="sr-only">{{ metLabel() }} </span> }
        <span>{{ rule.label }}</span>
      </li>
    }
  </ul>`,
  styles: `
    ul { padding:0; margin:.65rem 0; list-style:none; font-size:.87rem; }
    li { display:flex; align-items:center; gap:.4rem; margin-block:.22rem; }
    .met { color:var(--ng-ar-ds-primary,var(--ds-primary,#28684e)); text-decoration:line-through; }
    svg { width:1rem; height:1rem; flex:none; }
    .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }`,
})
export class BackupPasswordRules {
  readonly metLabel = input.required<string>();
  readonly rules = input.required<readonly { label: string; passed: boolean }[]>();
}
