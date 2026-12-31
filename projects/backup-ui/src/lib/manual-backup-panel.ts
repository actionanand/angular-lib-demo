import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { BackupLoadingOverlay, BackupPasswordField, BackupPasswordRules, SyncLanguage, backupActivityLabel,
  backupDialogOpener, restoreBackupDialogFocus, trackBackupDialogViewport } from '@ng-ar/dropbox-sync';
import { DropboxSyncError, SyncTheme, configuredPasswordRules } from '@ng-ar/backup-core';
import { ManualBackupService, ManualBackupStorageError, ManualDelivery, NativeManualSelection } from '@ng-ar/manual-backup';
import { LucideArchive, LucideSettings, LucideDownload, LucideShare2, LucideFileUp, LucideX } from '@lucide/angular';
import { ManualBackupMessage, manualMessages } from './manual-messages';

type DialogMode = 'settings' | 'setup' | 'historical' | 'change' | 'reset' | 'reset-biometric' | 'destination' | 'review';
type PanelAction = { current(): boolean; own<T>(request: Promise<T>): Promise<T> };

@Component({
  selector: 'ng-ar-manual-backup',
  imports: [BackupLoadingOverlay, BackupPasswordField, BackupPasswordRules, LucideArchive, LucideSettings, LucideDownload, LucideShare2, LucideFileUp, LucideX],
  templateUrl: './manual-backup-panel.html',
  styleUrl: './manual-backup-panel.css',
  host: { '[attr.data-ds-theme]': 'themeMode()' },
})
export class ManualBackupPanel {
  readonly manual = inject(ManualBackupService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly language = input<string>('en');
  readonly fallbackLanguage = input<SyncLanguage>('en');
  readonly themeMode = input<SyncTheme>('host');
  readonly translations = input<Partial<Record<ManualBackupMessage, string>>>({});
  readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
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
  private readonly working = signal(false);
  readonly loading = computed(() => {
    if (!this.manual.hostAccess()) return false;
    const operation = this.manual.operation();
    if (!operation) return this.working();
    if (operation.type === 'save' && this.manual.platform === 'android') {
      const stage = this.manual.saveProgress()?.stage;
      return stage === 'selected' || stage === 'writing';
    }
    return !['biometric', 'select', 'share'].includes(operation.type);
  });
  readonly cancelling = signal<string | null>(null);
  readonly busy = computed(() => this.working() || !!this.manual.operation() ||
    (this.manual.hostAccess() && !this.manual.authorizationReady()));
  readonly closeBlocked = computed(() => {
    const operation = this.manual.operation();
    return this.busy() && operation?.type !== 'biometric' && (this.mode() !== 'settings' || !!operation);
  });
  readonly datasetBusy = computed(() => this.busy() || this.manual.datasetBusy());
  private owner = 0;
  private browserPicker?: { input: HTMLInputElement; owner: number; generation: number };
  private destroyed = false;
  private operationId?: string;
  private preparedId?: string;
  private reviewId?: string;
  private ownsSelection = false;
  private stopViewportTracking?: () => void;
  private dialogOpener?: HTMLElement;
  private resumeCreate = false;
  private readonly locale = computed(() => {
    const prefix = this.language().toLowerCase().split('-')[0];
    return prefix === 'en' || prefix === 'ta' || prefix === 'sa' ? prefix : this.fallbackLanguage();
  });
  readonly resetting = computed(() => this.mode() === 'reset' || this.mode() === 'reset-biometric');
  readonly newPassword = computed(() => this.mode() === 'setup' || this.mode() === 'change' || this.resetting());
  readonly passwordRows = computed(() => {
    const policy = this.manual.config.passwordPolicy;
    const failed = this.manual.validatePassword(this.password());
    const rules = configuredPasswordRules(policy);
    return rules.map(rule => ({ label: this.text(rule) + (rule === 'length' ? ` (${policy?.minimumLength ?? 12}–${policy?.maximumLength ?? 1024})` : ''),
      passed: !!this.password() && !failed.includes(rule) }));
  });
  readonly canSubmit = computed(() => {
    if (!this.manual.hostAccess() || !this.manual.authorizationReady() || this.busy() || !this.password() || this.manual.datasetBusy()) return false;
    if (!this.newPassword()) return true;
    return this.password() === this.confirmation() && this.passwordRows().every(rule => rule.passed)
      && (!this.resetting() || this.consent()) && (this.mode() !== 'change' || !!this.current())
      && (this.mode() !== 'reset-biometric' || (this.manual.biometricResetVerified() && this.manual.biometricAvailability() !== 'DISABLED'));
  });

  constructor() {
    let generation = this.manual.accessGeneration();
    effect(() => {
      const current = this.manual.accessGeneration();
      if (current !== generation) {
        generation = current;
        untracked(() => {
          this.dismissDialog();
          this.status.set(null);
          this.error.set(null);
        });
      }
    });
    effect(() => {
      const result = this.manual.restoreResult();
      if (!result || !this.manual.hostAccess() || this.working()) return;
      untracked(() => {
        if (result.outcome === 'restored') this.status.set('restored');
        else if (!this.error()) this.error.set('failed');
        this.manual.acknowledgeRestore(result.id);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.dismissDialog();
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
      case 'reset-biometric': return 'biometricReset';
      default: return 'setup';
    }
  }

  create(): void {
    if (this.datasetBusy()) return;
    this.perform(async action => {
      if (this.manual.passwordProtection) {
        const state = await this.manual.refreshPasswordState();
        if (!action.current()) return;
        if (state !== 'configured') {
          this.resumeCreate = true;
          this.open(state === 'unavailable' ? 'reset' : 'setup');
          return;
        }
      }
      await this.prepare(action);
    });
  }

  pick(): void {
    if (this.destroyed || this.datasetBusy() || !this.manual.hostAccess()) return;
    if (this.manual.platform === 'android') {
      this.perform(async action => {
        const file = await action.own(this.manual.pickNativeBackup());
        if (file) {
          if (action.current()) await this.inspect(file, action);
          else this.manual.releaseNativeSelection(file);
        }
      });
    } else if (this.manual.platform === 'web') {
      this.retireBrowserPicker();
      const input = this.host.ownerDocument.createElement('input');
      input.type = 'file';
      input.accept = this.manual.restoreFileAccept;
      input.hidden = true;
      this.browserPicker = { input, owner: this.owner, generation: this.manual.accessGeneration() };
      input.onchange = () => this.select(input);
      input.oncancel = () => this.retireBrowserPicker(input);
      this.host.append(input);
      input.click();
    }
  }

  select(input: HTMLInputElement): void {
    const request = this.browserPicker;
    if (!request || request.input !== input) return;
    const file = input.files?.[0];
    this.retireBrowserPicker(input);
    if (this.destroyed || !this.manual.hostAccess() || this.datasetBusy() ||
        request.owner !== this.owner || request.generation !== this.manual.accessGeneration()) return;
    if (file) this.perform(action => this.inspect(file, action));
  }

  private retireBrowserPicker(input = this.browserPicker?.input): void {
    if (!input || this.browserPicker?.input !== input) return;
    this.browserPicker = undefined;
    input.onchange = null;
    input.oncancel = null;
    input.value = '';
    input.remove();
  }

  retryAuthorization(): void {
    void this.manual.retryNativeAuthorization();
  }

  private async prepare(action: PanelAction): Promise<void> {
    const prepared = await action.own(this.manual.prepare());
    if (!action.current()) { this.manual.discardPrepared(prepared.id); return; }
    this.preparedId = prepared.id;
    this.open('destination');
  }

  private async inspect(file: File | NativeManualSelection, action: PanelAction): Promise<void> {
    try {
      this.showReview((await action.own(this.manual.preview(file))).id, action);
    } catch (error) {
      if (!action.current()) { this.manual.releaseNativeSelection(file); return; }
      if (error instanceof DropboxSyncError && (error.code === 'password-required' || error.code === 'wrong-password')) {
        this.ownsSelection = true;
        this.open('historical');
        if (error.code === 'wrong-password') this.error.set('wrongPassword');
      } else {
        this.manual.releaseNativeSelection(file);
        throw error;
      }
    }
  }

  settings(): void {
    if (this.busy()) return;
    this.open('settings');
    this.perform(async () => { await this.manual.refreshPasswordState(); });
  }

  open(mode: DialogMode): void {
    const dialog = this.dialog()?.nativeElement;
    if (this.destroyed || !dialog?.isConnected || !this.manual.hostAccess()) return;
    if (this.mode() === 'settings' && mode !== 'settings' && mode !== 'reset-biometric') this.manual.stopBiometricAvailability();
    this.clearFields();
    this.error.set(null);
    this.mode.set(mode);
    if (mode === 'settings') void this.manual.observeBiometricAvailability();
    if (!dialog.open) {
      this.rememberDialogOpener();
      dialog.showModal();
      this.stopViewportTracking = trackBackupDialogViewport(dialog);
    }
    else dialog.querySelector<HTMLElement>('h3')?.focus();
  }

  beginBiometricReset(): void {
    const mode = this.mode();
    if ((mode !== 'settings' && mode !== 'reset-biometric') || this.manual.biometricAvailability() !== 'AVAILABLE' ||
        this.manual.biometricResetVerified()) return;
    this.perform(async action => {
      await action.own(this.manual.authenticateBiometricReset(this.text('biometricReset'), this.text('cancel')));
      if (action.current() && mode === 'settings') this.open('reset-biometric');
    });
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const mode = this.mode();
    const password = this.password();
    const confirmation = this.confirmation();
    const current = this.current();
    this.perform(async action => {
      if (mode === 'historical') {
        this.showReview((await action.own(this.manual.retryPreview(password))).id, action);
      } else {
        if (mode === 'change') await action.own(this.manual.changePassword(current, password, confirmation));
        else if (mode === 'reset') await action.own(this.manual.resetPassword(password, confirmation, true));
        else if (mode === 'reset-biometric') await action.own(this.manual.resetPasswordWithBiometrics(password, confirmation, true));
        else await action.own(this.manual.setPassword(password, confirmation));
        if (!action.current()) return;
        if (this.resumeCreate) {
          this.resumeCreate = false;
          await this.prepare(action);
        } else {
          this.dismissDialog();
          this.status.set('credentialSaved');
        }
      }
    });
  }

  deliver(destination: 'save' | 'share', id: string): void {
    this.perform(async action => {
      const result = await action.own(this.manual[destination](id));
      if (action.current()) this.deliveryStatus(result);
    });
  }

  restore(id: string, mode: 'merge' | 'replace'): void {
    if (this.datasetBusy()) return;
    this.perform(async action => {
      await action.own(this.manual.restore(id, mode, true));
      if (!action.current()) return;
      this.dismissDialog();
    });
  }

  close(): void {
    if (this.closeBlocked()) return;
    this.dismissDialog();
  }

  private dismissDialog(): void {
    const owner = ++this.owner;
    const opener = this.dialogOpener;
    this.dialogOpener = undefined;
    this.retireBrowserPicker();
    this.working.set(false);
    if (this.operationId) void this.manual.cancelOperation(this.operationId);
    this.operationId = undefined;
    if (!this.destroyed && this.mode()) this.dialog()?.nativeElement.close();
    this.stopViewportTracking?.();
    this.stopViewportTracking = undefined;
    this.mode.set(null);
    this.manual.dismissBiometricReset();
    this.manual.stopBiometricAvailability();
    this.resumeCreate = false;
    if (this.reviewId) this.manual.dismissRestore(this.reviewId);
    else if (this.ownsSelection) this.manual.dismissRestore();
    if (this.preparedId) this.manual.discardPrepared(this.preparedId);
    this.reviewId = undefined;
    this.preparedId = undefined;
    this.ownsSelection = false;
    this.clearFields();
    restoreBackupDialogFocus(opener, () => owner === this.owner && !this.destroyed && this.manual.hostAccess());
  }

  private rememberDialogOpener(): void {
    this.dialogOpener ??= backupDialogOpener(this.host);
  }

  progressText(): ManualBackupMessage {
    const stage = this.manual.saveProgress()?.stage;
    if (stage === 'waiting') return 'waitingDestination';
    if (stage === 'selected') return 'destinationSelected';
    if (stage === 'writing') return 'writingFile';
    return 'working';
  }

  loadingLabel(): string {
    const operation = this.manual.operation();
    if (operation?.id === this.cancelling()) return this.text('cancelling');
    const activity = this.manual.activity();
    if (activity) return backupActivityLabel(activity, this.locale());
    switch (operation?.type) {
      case 'prepare': return backupActivityLabel('preparing', this.locale());
      case 'preview': return backupActivityLabel('previewing', this.locale());
      case 'password': return backupActivityLabel('password', this.locale());
      case 'restore': return backupActivityLabel('restoring', this.locale());
      case 'save': return this.text(this.progressText());
      default: return this.text('checkingPasswordState');
    }
  }

  loadingPercentage(): number | null {
    const progress = this.manual.transferProgress();
    return progress && progress.total > 0 && progress.bytes >= 0 && progress.bytes <= progress.total
      ? Math.round(progress.bytes * 100 / progress.total) : null;
  }

  canCancelLoading(): boolean {
    const operation = this.manual.operation();
    return operation ? operation.canCancel && this.cancelling() !== operation.id : this.mode() === 'settings';
  }

  stopLoading(): void {
    const operation = this.manual.operation();
    if (!operation && this.mode() === 'settings') { this.close(); return; }
    if (!operation?.canCancel || this.cancelling() === operation.id) return;
    this.cancelling.set(operation.id);
    void this.manual.cancelOperation(operation.id).catch(() => false).finally(() => {
      if (this.cancelling() === operation.id) this.cancelling.set(null);
    });
  }

  private showReview(id: string, action: PanelAction): void {
    if (!action.current()) { this.manual.dismissRestore(id); return; }
    this.reviewId = id;
    this.ownsSelection = false;
    this.open('review');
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

  private perform(action: (owner: PanelAction) => Promise<void>): void {
    if (this.destroyed || this.busy() || !this.manual.hostAccess()) return;
    if (!this.mode()) this.rememberDialogOpener();
    this.retireBrowserPicker();
    const owner = ++this.owner;
    const generation = this.manual.accessGeneration();
    const current = () => !this.destroyed && owner === this.owner && generation === this.manual.accessGeneration();
    this.working.set(true);
    this.error.set(null);
    this.status.set(null);
    void action({ current, own: request => { this.operationId = this.manual.operation()?.id; return request; } }).catch(error => {
      if (!current()) return;
      if (error instanceof ManualBackupStorageError) {
        this.error.set(error.code === 'document-permission' ? 'documentPermission' : error.code === 'file-missing' ? 'fileMissing' : 'storage');
        return;
      }
      if (!(error instanceof DropboxSyncError)) { this.error.set('failed'); return; }
      switch (error.code) {
        case 'cancelled': break;
        case 'busy': this.error.set('busy'); break;
        case 'permission': this.error.set('locked'); break;
        case 'unsupported-platform': this.error.set('unavailable'); break;
        case 'wrong-password': this.error.set('wrongPassword'); break;
        case 'local-changed': this.dismissDialog(); this.error.set('stale'); break;
        case 'too-large': this.error.set('tooLarge'); break;
        case 'invalid-backup': case 'unsupported-encryption': this.error.set('invalid'); break;
        default: this.error.set('failed');
      }
    }).finally(() => {
      if (owner !== this.owner) return;
      this.operationId = undefined;
      this.working.set(false);
      if (!this.mode()) this.dialogOpener = undefined;
    });
  }
}
