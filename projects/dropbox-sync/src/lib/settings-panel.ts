import { Component, DestroyRef, ElementRef, WritableSignal, afterNextRender, computed, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { LucideCheck, LucideChevronRight, LucideCloudBackup, LucideEye, LucideEyeOff, LucideLink, LucideRefreshCw,
  LucideSettings, LucideShieldCheck, LucideUnplug, LucideX } from '@lucide/angular';
import { BackupEntry, DropboxSyncError, PasswordRule, RestoreReview, SyncSchedule, SyncTheme, passwordFailures } from './contracts';
import { NativePreferences, NativeResults } from './native-contracts';
import { DropboxSyncService } from './dropbox-sync.service';
import { errorKeys, syncMessages, SyncLanguage, SyncMessage } from './messages';

@Component({
  selector: 'ng-ar-dropbox-sync',
  imports: [LucideCheck, LucideChevronRight, LucideCloudBackup, LucideEye, LucideEyeOff, LucideLink, LucideRefreshCw,
    LucideSettings, LucideShieldCheck, LucideUnplug, LucideX],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.css',
  host: { '[attr.data-ds-theme]': 'theme()', '[attr.lang]': 'locale()' },
})
export class DropboxSyncPanel {
  readonly sync = inject(DropboxSyncService);
  private readonly destroy = inject(DestroyRef);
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
  readonly confirmationVisible = signal(false);
  readonly dialogVisible = signal(false);
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly screen = signal<'restore' | 'conflict' | 'rotation' | 'setup' | 'reset' | 'resume' | 'abandon' | 'settings' | 'unlock' | 'disconnect'>('restore');
  readonly localReview = signal<BackupEntry | null>(null);
  readonly nativeConflict = signal<string | null>(null);
  readonly conflictDetails = signal<RestoreReview | null>(null);
  readonly comparingHead = signal(false);
  readonly resetReview: WritableSignal<NativeResults['reviewReset'] | null> = signal(null);
  readonly scheduleDraft = linkedSignal(() => this.sync.schedule());
  readonly preferences = signal<NativePreferences | null>(null);
  readonly sizeDraft = signal('');
  readonly retentionDraft = signal('');
  readonly retentionConsent = signal(false);
  readonly nativePasswordRules = signal<readonly PasswordRule[] | null>(null);
  private readonly nativePolicy = signal<{ rules?: readonly PasswordRule[]; minimumLength?: number | null;
    maximumLength?: number | null } | null>(null);
  private pendingReview?: { file: BackupEntry; current: boolean; accountId: string };
  private pendingBackup?: 'sync' | 'backup';
  private readonly rendered = signal(false);
  readonly weekdays = [1, 2, 3, 4, 5, 6, 7] as const;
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
      case 'settings': return 'settings';
      case 'unlock': return 'unlock';
      case 'disconnect': return 'disconnect';
    }
  });
  readonly passwordRules = computed(() => this.sync.platform === 'android' ? this.nativePasswordRules() ?? []
    : passwordFailures(this.nextPassword(), this.sync.config.passwordPolicy));
  readonly displayedRules = computed<readonly PasswordRule[]>(() => {
    if (this.sync.platform === 'android') {
      return [...new Set([...(this.nativePolicy()?.rules ?? []), ...this.passwordRules()])];
    }
    const policy = this.sync.config.passwordPolicy;
    const rules: PasswordRule[] = ['length'];
    if (policy?.requireUppercase) rules.push('uppercase');
    if (policy?.requireLowercase) rules.push('lowercase');
    if (policy?.requireNumber) rules.push('number');
    if (policy?.requireSpecialCharacter) rules.push('special');
    if (policy?.rejectWeakPasswords ?? true) rules.push('weak');
    return rules;
  });
  readonly requiresNewPassword = computed(() => this.screen() === 'rotation' || this.screen() === 'setup'
    || (this.screen() === 'reset' && this.resetReview()?.pending === false));
  readonly nativePasswordChecked = computed(() => this.nativePasswordRules() !== null
    && this.validatedSession() === this.sync.account()?.id);
  readonly canConfirm = computed(() => !this.sync.operation()
    && (this.screen() !== 'rotation' || !!this.password() || this.sync.hasSessionPassword())
    && (this.screen() !== 'unlock' || !!this.password())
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
    this.destroy.onDestroy(() => {
      this.resetPasswordValidation();
      this.clearPasswordFields();
      this.sync.dismissRestore();
    });
    let accountId: string | undefined;
    effect(() => {
      const next = this.sync.account()?.id;
      const allowed = this.sync.hostAccess();
      if (this.rendered() && (!allowed || (accountId && next !== accountId))) untracked(() => this.dismiss());
      accountId = next;
    });
    effect(() => {
      if (this.rendered() && this.sync.account() && !this.sync.historyStale() && !this.sync.operation()) {
        untracked(() => this.perform(() => this.offerHead()));
      }
    });
    afterNextRender(() => {
      this.rendered.set(true);
      if (this.sync.config.enabled === false || !this.sync.hostAccess()) return;
      this.perform(async () => {
        if (!this.sync.account() || this.sync.historyStale()) await this.sync.refresh();
      });
    });
  }

  async connect(): Promise<void> {
    await this.sync.connect();
  }

  async refresh(): Promise<void> {
    await this.sync.refresh();
  }

  private async offerHead(): Promise<void> {
    if (this.destroy.destroyed || this.dialog().nativeElement.open) return;
    const file = this.sync.claimHeadReview();
    if (file) await this.review(file, true);
  }

  formatDate(value: string): string {
    const date = Date.parse(value);
    return Number.isFinite(date) ? new Intl.DateTimeFormat(this.locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date)
      : this.text('unknownDate');
  }

  formatSize(bytes: number): string {
    const megabyte = bytes >= 1024 * 1024;
    return new Intl.NumberFormat(this.locale(), { style: 'unit', unit: megabyte ? 'megabyte' : 'kilobyte',
      maximumFractionDigits: bytes > 0 && bytes < 1024 ? 2 : 1 }).format(bytes / (megabyte ? 1024 * 1024 : 1024));
  }

  weekday(day: number, width: 'short' | 'long'): string {
    return new Intl.DateTimeFormat(this.locale(), { weekday: width, timeZone: 'UTC' })
      .format(new Date(Date.UTC(2024, 0, day)));
  }

  lengthRange(): string {
    const policy = this.sync.platform === 'android' ? this.nativePolicy() : this.sync.config.passwordPolicy;
    const min = policy?.minimumLength ?? (this.sync.platform === 'android' ? undefined : 12);
    const max = policy?.maximumLength ?? (this.sync.platform === 'android' ? undefined : 1024);
    if (min && max) return ` (${min}–${max})`;
    return min ? ` (≥${min})` : max ? ` (≤${max})` : '';
  }

  busyLabel(): SyncMessage {
    switch (this.sync.operation()) {
      case 'backup': return 'workingBackup';
      case 'preview': return 'workingPreview';
      case 'restore': return 'workingRestore';
      case 'connect':
      case 'refresh': return 'workingConnection';
      default: return 'busy';
    }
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

  async review(file: BackupEntry, current = false): Promise<void> {
    const accountId = this.sync.account()?.id;
    if (!accountId) return;
    try {
      await this.sync.previewRestore(file, undefined, current);
      this.comparingHead.set(current);
      this.openDialog('restore');
    } catch (error) {
      if (!this.needsPassword(error) || this.sync.account()?.id !== accountId) throw error;
      this.pendingReview = { file, current, accountId };
      this.openDialog('unlock');
    }
  }

  async requestBackup(force: boolean): Promise<void> {
    const accountId = this.sync.account()?.id;
    if (!accountId) return;
    if (!this.sync.history().length && ((this.androidPassword() && this.sync.passwordStatus() === 'NOT_CONFIGURED')
        || (this.sync.capabilities.browserPassword && this.sync.config.passwordProtection && !this.sync.hasSessionPassword()))) {
      this.pendingBackup = force ? 'backup' : 'sync';
      this.openDialog('setup');
      return;
    }
    const head = this.sync.history()[0];
    if (head && this.androidPassword() && this.sync.passwordStatus() === 'REQUIRED') {
      this.pendingBackup = force ? 'backup' : 'sync';
      this.pendingReview = { file: head, current: true, accountId };
      this.openDialog('unlock');
      return;
    }
    try {
      await (force ? this.sync.createBackup() : this.sync.syncNow());
    } catch (error) {
      if (!this.needsPassword(error) || this.sync.account()?.id !== accountId) throw error;
      this.pendingBackup = force ? 'backup' : 'sync';
      const file = this.sync.history()[0];
      if (file) {
        this.pendingReview = { file, current: true, accountId };
        this.openDialog('unlock');
      } else {
        this.openDialog('setup');
      }
    }
  }

  private needsPassword(error: unknown): boolean {
    return error instanceof DropboxSyncError && (error.code === 'password-required' || error.code === 'wrong-password');
  }

  async reviewLocal(file: BackupEntry): Promise<void> {
    await this.sync.reviewKeepLocal(file);
    this.localReview.set(file);
    this.openDialog('conflict');
  }

  async reviewCurrentLocal(): Promise<void> {
    const file = this.sync.restoreFile();
    if (file) await this.reviewLocal(file);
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
    const review = this.pendingReview;
    if (!review || review.accountId !== this.sync.account()?.id) return;
    const password = this.password();
    const nativeCurrent = this.sync.platform === 'android' && review.current;
    if (nativeCurrent) {
      await this.sync.androidAction('unlockHead', {
        fileId: review.file.id, revision: review.file.revision, contentHash: review.file.contentHash, password,
      });
    }
    await this.sync.previewRestore(review.file, nativeCurrent ? undefined : password, review.current);
    this.comparingHead.set(review.current);
    this.clearPasswordFields();
    this.pendingReview = undefined;
    const backup = this.pendingBackup;
    this.pendingBackup = undefined;
    if (backup && this.sync.platform === 'android') {
      this.dismiss();
      await this.requestBackup(backup === 'backup');
    } else {
      this.openDialog('restore');
    }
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
        this.nativePolicy.set({ ...validation, rules: validation.rules?.map(rule => labels[rule] ?? 'length') });
      }
    } catch {
      if (remainsCurrent()) this.validationFailed.set(true);
    }
  }

  async saveSchedule(): Promise<void> {
    const draft: SyncSchedule = this.scheduleDraft();
    if (this.sync.platform === 'android') await this.sync.setAndroidSchedule(draft);
    else this.sync.setForegroundSchedule(draft);
    this.dismiss();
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
    if (screen === 'settings') return this.saveSchedule();
    if (screen === 'unlock') return this.unlock();
    if (screen === 'disconnect') return this.disconnect();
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
        } else if (screen === 'setup') {
          if (this.sync.platform === 'android') await this.sync.setAndroidBackupPassword('create', next, confirmation);
          else if (this.pendingBackup === 'sync') await this.sync.syncNow(next, confirmation);
          else if (this.pendingBackup === 'backup') await this.sync.createBackup(next, confirmation);
          else await this.sync.setBrowserSessionPassword(next, confirmation);
        }
        else await this.sync.rotatePassword(old, next, confirmation);
        this.dismiss();
      } catch (error) {
        if (screen === 'reset') this.dismiss();
        throw error;
      }
    } else if (screen === 'conflict') {
      const file = this.localReview();
      const nativeTicket = this.nativeConflict();
      this.localReview.set(null);
      this.nativeConflict.set(null);
      this.conflictDetails.set(null);
      if (nativeTicket) await this.sync.androidAction('keepLocal', { ticket: nativeTicket, consent: true });
      else if (file) await this.sync.keepLocal(file);
    } else if (screen === 'resume') {
      await this.sync.androidAction('resumeReset', { consent: true });
    } else if (screen === 'abandon') {
      if (this.sync.platform === 'android') await this.sync.androidAction('abandonUpload', { consent: true });
      else await this.sync.abandonBrowserUpload(true);
    } else {
      await this.sync.restore('replace');
    }
    this.dismiss();
  }

  async merge(): Promise<void> {
    await this.sync.restore('merge');
    this.dismiss();
  }

  dismiss(): void {
    if (!this.destroy.destroyed) this.dialog().nativeElement.close();
    this.dialogVisible.set(false);
    this.scheduleDraft.set(this.sync.schedule());
    this.sync.dismissRestore();
    this.localReview.set(null);
    this.nativeConflict.set(null);
    this.conflictDetails.set(null);
    this.comparingHead.set(false);
    this.resetReview.set(null);
    this.pendingReview = undefined;
    this.pendingBackup = undefined;
    this.clearPasswordFields();
  }

  private clearPasswordFields(): void {
    this.password.set('');
    this.passwordVisible.set(false);
    this.setNewPassword('');
    this.confirmation.set('');
    this.nextPasswordVisible.set(false);
    this.confirmationVisible.set(false);
  }

  openDialog(screen: ReturnType<typeof this.screen>): void {
    if (this.destroy.destroyed || !this.sync.hostAccess()) return;
    this.screen.set(screen);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    else requestAnimationFrame(() => {
      if (dialog.open && this.screen() === screen) dialog.querySelector<HTMLElement>('h3')?.focus();
    });
    this.dialogVisible.set(true);
    if (this.sync.platform === 'android' && this.requiresNewPassword()) {
      this.validationTimer = setTimeout(() => void this.validateNativePassword(), 0);
    }
  }

  async disconnect(): Promise<void> {
    this.password.set('');
    this.browserConfirmation.set('');
    this.preferences.set(null);
    this.dismiss();
    await this.sync.disconnect();
  }
}
