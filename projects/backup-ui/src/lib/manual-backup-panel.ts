import { Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { BackupPasswordField, BackupPasswordRules, SyncLanguage } from '@ng-ar/dropbox-sync';
import { DropboxSyncError, SyncTheme } from '@ng-ar/backup-core';
import { ManualBackupService, ManualDelivery } from '@ng-ar/manual-backup';
import { LucideArchive, LucideSettings, LucideDownload, LucideShare2, LucideFileUp, LucideX } from '@lucide/angular';
import { ManualBackupMessage, manualMessages } from './manual-messages';

type DialogMode = 'settings' | 'setup' | 'historical' | 'change' | 'reset' | 'destination' | 'review';

@Component({
  selector: 'ng-ar-manual-backup',
  imports: [BackupPasswordField, BackupPasswordRules, LucideArchive, LucideSettings, LucideDownload, LucideShare2, LucideFileUp, LucideX],
  templateUrl: './manual-backup-panel.html',
  styleUrl: './manual-backup-panel.css',
  host: { '[attr.data-ds-theme]': 'themeMode()' },
})
export class ManualBackupPanel {
  readonly manual = inject(ManualBackupService);
  readonly language = input<string>('en');
  readonly fallbackLanguage = input<SyncLanguage>('en');
  readonly themeMode = input<SyncTheme>('host');
  readonly translations = input<Partial<Record<ManualBackupMessage, string>>>({});
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');
  readonly mode = signal<DialogMode | null>(null);
  readonly status = signal<ManualBackupMessage | null>(null);
  readonly error = signal<ManualBackupMessage | null>(null);
  readonly password = signal('');
  readonly current = signal('');
  readonly confirmation = signal('');
  readonly showPassword = signal(false);
  readonly showCurrent = signal(false);
  readonly showConfirmation = signal(false);
  readonly consent = signal(false);
  private resumeCreate = false;
  private readonly locale = computed(() => {
    const prefix = this.language().toLowerCase().split('-')[0];
    return prefix === 'en' || prefix === 'ta' || prefix === 'sa' ? prefix : this.fallbackLanguage();
  });
  readonly newPassword = computed(() => this.mode() === 'setup' || this.mode() === 'change' || this.mode() === 'reset');
  readonly passwordRows = computed(() => {
    const policy = this.manual.config.passwordPolicy;
    const failed = this.manual.validatePassword(this.password());
    const rules = ['length'] as ('length' | 'uppercase' | 'lowercase' | 'number' | 'special' | 'weak')[];
    if (policy?.requireUppercase) rules.push('uppercase');
    if (policy?.requireLowercase) rules.push('lowercase');
    if (policy?.requireNumber) rules.push('number');
    if (policy?.requireSpecialCharacter) rules.push('special');
    if (policy?.rejectWeakPasswords ?? true) rules.push('weak');
    return rules.map(rule => ({ label: this.text(rule) + (rule === 'length' ? ` (${policy?.minimumLength ?? 12}–${policy?.maximumLength ?? 1024})` : ''),
      passed: !!this.password() && !failed.includes(rule) }));
  });
  readonly canSubmit = computed(() => {
    if (this.manual.operation() || !this.password()) return false;
    if (!this.newPassword()) return true;
    return this.password() === this.confirmation() && this.passwordRows().every(rule => rule.passed)
      && (this.mode() !== 'reset' || this.consent()) && (this.mode() !== 'change' || !!this.current());
  });

  constructor() {
    effect(() => {
      if (!this.manual.hostAccess()) this.dismissDialog();
    });
  }

  text(key: ManualBackupMessage): string {
    return this.translations()[key] ?? manualMessages[key][this.locale() === 'en' ? 0 : this.locale() === 'ta' ? 1 : 2];
  }

  title(): ManualBackupMessage {
    switch (this.mode()) {
      case 'destination': return 'ready';
      case 'review': return 'review';
      case 'settings': return 'settings';
      case 'historical': return 'historical';
      case 'change': return 'change';
      case 'reset': return 'reset';
      default: return 'setup';
    }
  }

  create(): void {
    this.perform(async () => {
      if (this.manual.passwordProtection) {
        const state = await this.manual.refreshPasswordState();
        if (state !== 'configured') {
          this.resumeCreate = true;
          this.open(state === 'unavailable' ? 'reset' : 'setup');
          return;
        }
      }
      await this.manual.prepare();
      this.open('destination');
    });
  }

  pick(): void {
    if (this.manual.platform === 'android') {
      this.perform(async () => { const file = await this.manual.pickNativeFile(); if (file) await this.inspect(file); });
    } else this.picker().nativeElement.click();
  }

  select(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) this.perform(() => this.inspect(file));
  }

  private async inspect(file: File): Promise<void> {
    try {
      await this.manual.preview(file);
      this.open('review');
    } catch (error) {
      if (error instanceof DropboxSyncError && (error.code === 'password-required' || error.code === 'wrong-password')) {
        this.open('historical');
        if (error.code === 'wrong-password') this.error.set('wrongPassword');
      } else throw error;
    }
  }

  settings(): void {
    this.open('settings');
    this.perform(async () => { await this.manual.refreshPasswordState(); });
  }

  open(mode: DialogMode): void {
    if (!this.manual.hostAccess()) return;
    this.clearFields();
    this.error.set(null);
    this.mode.set(mode);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    else requestAnimationFrame(() => dialog.querySelector<HTMLElement>('h3')?.focus());
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const mode = this.mode();
    const password = this.password();
    const confirmation = this.confirmation();
    const current = this.current();
    this.perform(async () => {
      if (mode === 'historical') {
        await this.manual.retryPreview(password);
        this.open('review');
      } else {
        if (mode === 'change') await this.manual.changePassword(current, password, confirmation);
        else if (mode === 'reset') await this.manual.resetPassword(password, confirmation, true);
        else await this.manual.setPassword(password, confirmation);
        if (this.resumeCreate) {
          this.resumeCreate = false;
          await this.manual.prepare();
          this.open('destination');
        } else {
          this.close();
          this.status.set('credentialSaved');
        }
      }
    });
  }

  deliver(destination: 'save' | 'share', id: string): void {
    this.perform(async () => this.deliveryStatus(await this.manual[destination](id)));
  }

  restore(id: string, mode: 'merge' | 'replace'): void {
    this.perform(async () => {
      await this.manual.restore(id, mode, true);
      this.close();
      this.status.set('restored');
    });
  }

  close(): void {
    if (this.manual.operation()) return;
    this.dismissDialog();
  }

  private dismissDialog(): void {
    if (this.mode()) this.dialog().nativeElement.close();
    this.mode.set(null);
    this.resumeCreate = false;
    this.manual.dismissRestore();
    this.manual.discardPrepared();
    this.clearFields();
  }

  size(bytes: number): string {
    return bytes < 1024 ? `${bytes} B` : `${new Intl.NumberFormat(this.locale(), { maximumFractionDigits: 1 }).format(bytes / 1024)} KiB`;
  }

  private clearFields(): void {
    this.password.set('');
    this.current.set('');
    this.confirmation.set('');
    this.showPassword.set(false);
    this.showCurrent.set(false);
    this.showConfirmation.set(false);
    this.consent.set(false);
  }

  private deliveryStatus(result: ManualDelivery): void {
    if (result !== 'cancelled') this.status.set(result === 'saved' ? 'saved' : result === 'download-started' ? 'download' : 'shared');
  }

  private perform(action: () => Promise<void>): void {
    this.error.set(null);
    this.status.set(null);
    void action().catch(error => {
      if (!(error instanceof DropboxSyncError)) { this.error.set('failed'); return; }
      switch (error.code) {
        case 'cancelled': break;
        case 'busy': this.error.set('busy'); break;
        case 'permission': this.error.set('locked'); break;
        case 'unsupported-platform': this.error.set('unavailable'); break;
        case 'wrong-password': this.error.set('wrongPassword'); break;
        case 'local-changed': this.error.set('stale'); break;
        case 'too-large': this.error.set('tooLarge'); break;
        case 'invalid-backup': case 'unsupported-encryption': this.error.set('invalid'); break;
        default: this.error.set('failed');
      }
    });
  }
}
