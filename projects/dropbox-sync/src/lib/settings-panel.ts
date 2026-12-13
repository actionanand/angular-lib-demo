import { Component, DestroyRef, ElementRef, WritableSignal, afterNextRender, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { LucideCloudBackup, LucideDownload, LucideEye, LucideEyeOff, LucideLink, LucideRefreshCw,
  LucideUnplug, LucideX } from '@lucide/angular';
import { BackupEntry, PasswordRule, RestoreReview, SyncSchedule, SyncTheme, passwordFailures } from './contracts';
import { NativePreferences, NativeResults } from './native-contracts';
import { DropboxSyncService } from './dropbox-sync.service';
import { errorKeys, syncMessages, SyncLanguage, SyncMessage } from './messages';

@Component({
  selector: 'ng-ar-dropbox-sync',
  imports: [LucideCloudBackup, LucideDownload, LucideEye, LucideEyeOff, LucideLink, LucideRefreshCw,
    LucideUnplug, LucideX],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.css',
  host: { '[attr.data-ds-theme]': 'theme()', '[attr.lang]': 'locale()' },
})
export class DropboxSyncPanel {
  readonly sync = inject(DropboxSyncService);
  readonly language = input<string>('en');
  readonly fallbackLanguage = input<SyncLanguage>('en');
  readonly translations = input<Partial<Record<SyncMessage, string>>>({});
  readonly themeMode = input<SyncTheme>();
  readonly password = signal('');
  readonly nextPassword = signal('');
  readonly confirmation = signal('');
  readonly browserConfirmation = signal('');
  readonly passwordVisible = signal(false);
  readonly nextPasswordVisible = signal(false);
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly screen = signal<'restore' | 'conflict' | 'rotation' | 'setup' | 'reset' | 'resume' | 'abandon'>('restore');
  readonly localReview = signal<BackupEntry | null>(null);
  readonly nativeConflict = signal<string | null>(null);
  readonly conflictDetails = signal<RestoreReview | null>(null);
  readonly resetReview: WritableSignal<NativeResults['reviewReset'] | null> = signal(null);
  readonly scheduleDraft = linkedSignal(() => this.sync.schedule());
  readonly preferences = signal<NativePreferences | null>(null);
  readonly sizeDraft = signal('');
  readonly retentionDraft = signal('');
  readonly retentionConsent = signal(false);
  readonly nativePasswordRules = signal<readonly PasswordRule[] | null>(null);
  readonly validationFailed = signal(false);
  private readonly validatedSession = signal<string | undefined>(undefined);
  private validationTimer?: ReturnType<typeof setTimeout>;
  private validationSequence = 0;
  readonly androidPassword = computed(() => this.sync.platform === 'android' && !!this.sync.config.passwordProtection);
  readonly reviewTitle = computed<SyncMessage>(() => {
    switch (this.screen()) {
      case 'restore': return 'preview';
      case 'rotation': return 'rotate';
      case 'setup': return 'setup';
      case 'reset': return 'reset';
      case 'resume': return 'resume';
      case 'abandon': return 'abandon';
      case 'conflict': return 'keep';
    }
  });
  readonly passwordRules = computed(() => this.sync.platform === 'android' ? this.nativePasswordRules() ?? []
    : passwordFailures(this.nextPassword(), this.sync.config.passwordPolicy));
  readonly requiresNewPassword = computed(() => this.screen() === 'rotation' || this.screen() === 'setup'
    || (this.screen() === 'reset' && this.resetReview()?.pending === false));
  readonly nativePasswordChecked = computed(() => this.nativePasswordRules() !== null
    && this.validatedSession() === this.sync.account()?.id);
  readonly canConfirm = computed(() => !this.sync.operation()
    && (this.screen() !== 'rotation' || !!this.password())
    && (!this.requiresNewPassword() || (!!this.nextPassword()
      && this.nextPassword() === this.confirmation() && !this.passwordRules().length
      && (this.sync.platform !== 'android' || this.nativePasswordChecked()))));
  readonly locale = computed<SyncLanguage>(() => {
    const language = this.language().toLowerCase().split('-')[0];
    return language === 'en' || language === 'ta' || language === 'sa' ? language : this.fallbackLanguage();
  });

  readonly theme = computed(() => {
    const mode = this.themeMode() ?? this.sync.config.theme ?? 'host';
    return mode === 'host' ? this.sync.config.hostTheme?.() ?? 'system' : mode;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.resetPasswordValidation());
    afterNextRender(() => {
      if (this.sync.config.enabled === false) return;
      this.perform(async () => {
        await this.sync.refresh();
        const schedule = this.sync.config.initialSchedule;
        if (schedule && this.sync.capabilities.foregroundScheduling) {
          this.sync.setForegroundSchedule(schedule, () => this.password() || undefined);
        }
      });
    });
  }

  text(key: SyncMessage): string {
    return this.translations()[key] ?? syncMessages[key][{ en: 0, ta: 1, sa: 2 }[this.locale()]];
  }

  errorText(): string | null {
    const error = this.sync.error();
    return error ? this.text(errorKeys[error]) : null;
  }

  perform(action: () => Promise<void>): void {
    // The service exposes a translated error category through its signal.
    void action().catch(() => undefined);
  }

  async review(file: BackupEntry): Promise<void> {
    await this.sync.previewRestore(file, this.password() || undefined);
    this.openDialog('restore');
  }

  async reviewLocal(file: BackupEntry): Promise<void> {
    await this.sync.reviewKeepLocal(file);
    this.localReview.set(file);
    this.openDialog('conflict');
  }

  async reviewAndroidConflict(): Promise<void> {
    const review = await this.sync.androidAction('check', {});
    if (!review.ticket || !review.remote) return;
    this.localReview.set(review.remote);
    this.nativeConflict.set(review.ticket);
    this.conflictDetails.set(review.details ?? null);
    this.openDialog('conflict');
  }

  async reviewPasswordReset(): Promise<void> {
    this.resetReview.set(await this.sync.androidAction('reviewReset', {}));
    this.openDialog('reset');
  }

  async unlock(): Promise<void> {
    await this.sync.setAndroidBackupPassword('unlock', this.password());
    this.password.set('');
    this.passwordVisible.set(false);
  }

  setFrequency(value: string): void {
    if (value === 'off' || value === 'manual' || value === 'daily' || value === 'weekly') {
      this.scheduleDraft.update(schedule => ({ ...schedule, frequency: value }));
    }
  }

  setNetwork(value: string): void {
    if (value === 'connected' || value === 'unmetered' || value === 'wifi') {
      this.scheduleDraft.update(schedule => ({ ...schedule, network: value }));
    }
  }

  setDraftTime(time: string): void {
    this.scheduleDraft.update(schedule => ({ ...schedule, time }));
  }

  setDraftWeekday(weekday: number): void {
    this.scheduleDraft.update(schedule => ({ ...schedule, weekday }));
  }

  setNewPassword(value: string): void {
    this.resetPasswordValidation();
    this.nextPassword.set(value);
    if (this.sync.platform === 'android' && value) {
      this.validationTimer = setTimeout(() => void this.validateNativePassword(), 200);
    }
  }

  private resetPasswordValidation(): void {
    clearTimeout(this.validationTimer);
    this.validationSequence++;
    this.nativePasswordRules.set(null);
    this.validatedSession.set(undefined);
    this.validationFailed.set(false);
  }

  private async validateNativePassword(): Promise<void> {
    const sequence = this.validationSequence;
    const value = this.nextPassword();
    const session = this.sync.account()?.id;
    const remainsCurrent = () => this.validationSequence === sequence && this.sync.account()?.id === session;
    const labels: Record<string, PasswordRule> = {
      UPPERCASE: 'uppercase', LOWERCASE: 'lowercase', NUMBER: 'number',
      SPECIAL_CHARACTER: 'special', WEAK_PASSWORD: 'weak',
    };
    try {
      const validation = await this.sync.validateAndroidBackupPassword(value);
      if (remainsCurrent()) {
        this.validatedSession.set(session);
        this.nativePasswordRules.set([...new Set(validation.failures.map(rule => labels[rule] ?? 'length'))]);
      }
    } catch {
      if (remainsCurrent()) this.validationFailed.set(true);
    }
  }

  saveSchedule(): Promise<void> {
    const draft: SyncSchedule = this.scheduleDraft();
    if (this.sync.platform === 'android') return this.sync.setAndroidSchedule(draft);
    return Promise.resolve().then(() => this.sync.setForegroundSchedule(draft, () => this.password() || undefined));
  }

  async loadPreferences(): Promise<void> {
    this.applyPreferences(await this.sync.androidAction('preferences', {}));
  }

  private applyPreferences(value: NativePreferences): void {
    this.preferences.set(value);
    this.sizeDraft.set(value.maxBackupBytes?.toString() ?? '');
    this.retentionDraft.set(value.retentionCount?.toString() ?? '');
  }

  async saveSize(): Promise<void> {
    const bytes = this.sizeDraft() ? Number(this.sizeDraft()) : null;
    if (bytes !== null && (!Number.isSafeInteger(bytes) || bytes < 1)) return;
    this.applyPreferences(await this.sync.androidAction('sizeLimit', { bytes }));
  }

  async saveRetention(): Promise<void> {
    const count = this.retentionDraft() ? Number(this.retentionDraft()) : null;
    if (!this.retentionConsent() || (count !== null && (!Number.isSafeInteger(count) || count < 1))) return;
    this.retentionConsent.set(false);
    this.applyPreferences(await this.sync.androidAction('retention', { count, consent: true }));
  }

  async positiveAction(): Promise<void> {
    if (!this.canConfirm()) return;
    const screen = this.screen();
    this.dialog().nativeElement.close();
    if (screen === 'rotation' || screen === 'setup' || screen === 'reset') {
      const old = this.password();
      const next = this.nextPassword();
      const confirmation = this.confirmation();
      try {
        if (screen === 'reset') {
          const review = this.resetReview();
          this.resetReview.set(null);
          if (review) await this.sync.androidAction('confirmReset', { ticket: review.ticket, consent: true,
            ...(!review.pending ? { password: next, confirmation } : {}) });
        } else if (screen === 'setup') await this.sync.setAndroidBackupPassword('create', next, confirmation);
        else await this.sync.rotatePassword(old, next, confirmation);
        this.password.set(this.sync.platform === 'android' ? '' : next);
      } finally {
        this.setNewPassword('');
        this.confirmation.set('');
        this.nextPasswordVisible.set(false);
      }
    } else if (screen === 'conflict') {
      const file = this.localReview();
      const nativeTicket = this.nativeConflict();
      this.localReview.set(null);
      this.nativeConflict.set(null);
      this.conflictDetails.set(null);
      if (nativeTicket) await this.sync.androidAction('keepLocal', { ticket: nativeTicket, consent: true });
      else if (file) await this.sync.keepLocal(file, this.password() || undefined, this.browserConfirmation());
    } else if (screen === 'resume') {
      await this.sync.androidAction('resumeReset', { consent: true });
    } else if (screen === 'abandon') {
      if (this.sync.platform === 'android') await this.sync.androidAction('abandonUpload', { consent: true });
      else await this.sync.abandonBrowserUpload(true);
    } else {
      await this.sync.restore('replace');
    }
  }

  dismiss(): void {
    this.dialog().nativeElement.close();
    this.sync.dismissRestore();
    this.localReview.set(null);
    this.nativeConflict.set(null);
    this.conflictDetails.set(null);
    this.resetReview.set(null);
    this.setNewPassword('');
    this.confirmation.set('');
    this.nextPasswordVisible.set(false);
  }

  openDialog(screen: ReturnType<typeof this.screen>): void {
    this.screen.set(screen);
    this.dialog().nativeElement.showModal();
  }

  async disconnect(): Promise<void> {
    this.password.set('');
    this.browserConfirmation.set('');
    this.preferences.set(null);
    this.dismiss();
    await this.sync.disconnect();
  }
}
