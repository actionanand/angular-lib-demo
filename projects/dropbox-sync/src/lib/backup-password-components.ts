import { Component, input, output } from '@angular/core';
import { LucideCheck, LucideEye, LucideEyeOff } from '@lucide/angular';

@Component({
  selector: 'ng-ar-backup-password-field',
  imports: [LucideEye, LucideEyeOff],
  template: `
    <div class="field">
      <label><span>{{ label() }}</span>
        <input [type]="visible() ? 'text' : 'password'" [attr.autocomplete]="autocomplete()"
          [value]="value()" (input)="changed.emit($event.target.value)" />
      </label>
      <button type="button" [attr.aria-label]="visibilityLabel()" [title]="visibilityLabel()" (click)="visibility.emit()">
        @if (visible()) { <svg lucideEyeOff aria-hidden="true"></svg> }
        @else { <svg lucideEye aria-hidden="true"></svg> }
      </button>
    </div>`,
  styles: `
    :host { display:block; min-width:0; margin-block:.75rem; }
    .field { display:grid; grid-template-columns:minmax(0,1fr); row-gap:.3rem; }
    label { display:contents; }
    span { grid-area:1 / 1; font-size:.88rem; }
    :is(input,button) { grid-area:2 / 1; }
    input { box-sizing:border-box; width:100%; min-height:46px; border:1px solid var(--ng-ar-ds-border,var(--ds-border,#dce4dc));
      color:inherit; background:var(--ng-ar-ds-surface,var(--ds-surface,#fff)); font:inherit; border-radius:.6rem; }
    input { padding-block:.55rem; padding-inline:.7rem calc(44px + .5rem); }
    button { z-index:1; justify-self:end; align-self:center; margin-inline-end:1px; display:grid; place-items:center;
      inline-size:44px; block-size:44px; padding:0; border:0; border-radius:.55rem;
      color:inherit; background:transparent; cursor:pointer; }
    :is(input,button):focus-visible { outline:2px solid var(--ng-ar-ds-primary,var(--ds-primary,#28684e)); }
    input:focus-visible { outline-offset:2px; }
    button:focus-visible { outline-offset:-4px; }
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
