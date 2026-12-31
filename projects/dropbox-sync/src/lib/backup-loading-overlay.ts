import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/** A top-layer modal that owns input only while a foreground action blocks its host. */
@Component({
  selector: 'ng-ar-backup-loading-overlay',
  template: `
    <dialog #overlay [attr.aria-label]="label()" (cancel)="$event.preventDefault(); requestCancel()">
      <div class="loading-content">
        <span class="loading-indicator" aria-hidden="true"></span>
        <p role="status" tabindex="-1" autofocus>{{ label() }}</p>
        @if (percentage(); as value) {
          <progress [attr.aria-label]="label()" max="100" [value]="value"></progress>
          <span aria-hidden="true">{{ value }}%</span>
        } @else if (percentage() === 0) {
          <progress [attr.aria-label]="label()" max="100" value="0"></progress>
          <span aria-hidden="true">0%</span>
        }
        @if (cancelLabel()) { <button type="button" (click)="requestCancel()">{{ cancelLabel() }}</button> }
      </div>
    </dialog>`,
  styles: `
    dialog { position:fixed; inset:0; margin:auto; max-inline-size:calc(100% - 2rem); inline-size:24rem;
      padding:1.25rem; border:1px solid var(--ds-border,#dce4dc); border-radius:1rem;
      color:inherit; background:var(--ds-surface,#fff); box-shadow:0 16px 36px #0004; }
    dialog::backdrop { background:rgb(18 30 24 / .46); }
    .loading-content { display:grid; justify-items:center; gap:.8rem; text-align:center; }
    p { margin:0; }
    progress { inline-size:min(100%, 15rem); accent-color:var(--ds-primary,#28684e); }
    button { min-block-size:44px; padding:.45rem .9rem; border-radius:.55rem; cursor:pointer;
      border:1px solid var(--ds-border,#dce4dc); color:inherit; background:var(--ds-surface,#fff); font:inherit; }
    button:focus-visible { outline:2px solid var(--ds-primary,#28684e); outline-offset:2px; }
    :host dialog .loading-indicator { inline-size:2.35rem; block-size:2.35rem; box-sizing:border-box;
      border:.21rem solid var(--ds-border,#dce4dc); border-inline-start-color:var(--ds-primary,#28684e);
      border-radius:50%; animation:ng-ar-backup-loader-spin .85s linear infinite !important; }
    @keyframes ng-ar-backup-loader-spin { to { transform:rotate(360deg); } }
  `,
})
export class BackupLoadingOverlay {
  readonly active = input.required<boolean>();
  readonly label = input.required<string>();
  readonly percentage = input<number | null>(null);
  readonly cancelLabel = input<string>();
  readonly cancelled = output<void>();
  private readonly overlay = viewChild<ElementRef<HTMLDialogElement>>('overlay');

  constructor() {
    effect(() => {
      const dialog = this.overlay()?.nativeElement;
      if (!dialog?.isConnected) return;
      if (this.active()) {
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) dialog.close();
    });
  }

  requestCancel(): void {
    if (this.active() && this.cancelLabel()) this.cancelled.emit();
  }
}
