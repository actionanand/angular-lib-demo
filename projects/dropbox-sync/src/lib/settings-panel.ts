import { backupDialogOpener, restoreBackupDialogFocus, trackBackupDialogViewport } from './backup-dialog';
import { Component, DestroyRef, ElementRef, WritableSignal, afterNextRender, computed, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { LucideChevronRight, LucideCloudBackup, LucideLink, LucideRefreshCw,
  LucideSettings, LucideShieldCheck, LucideUnplug, LucideX } from '@lucide/angular';
import { BackupEntry, DropboxOperationState, DropboxSyncError, DropboxSyncService, NativeBiometricAvailability, NativeNotificationStatus, NativePreferences, NativeResults, PasswordRule, RestoreReview, SyncErrorCode, SyncSchedule, SyncTheme, passwordFailures } from '@ng-ar/dropbox-sync/headless';
import { errorKeys, syncMessages, SyncLanguage, SyncMessage } from './messages';
import { BackupPasswordField, BackupPasswordRules } from './backup-password-components';
import { configuredPasswordRules } from '@ng-ar/backup-core';
import { BackupLoadingOverlay } from './backup-loading-overlay';
import { backupActivityMessage } from './backup-activity';

interface DialogWork {
  controller: AbortController;
  accountId: string | undefined;
  session: number;
  automatic?: BackupEntry;
  discoveringNativeOffer?: boolean;
  nativeOffer?: 'review' | 'unlock';
}

@Component({
  selector: 'ng-ar-dropbox-sync',
  imports: [BackupPasswordField, BackupPasswordRules, BackupLoadingOverlay, LucideChevronRight, LucideCloudBackup, LucideLink, LucideRefreshCw,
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
  readonly progressDialog = viewChild.required<ElementRef<HTMLDialogElement>>('progressDialog');
  readonly notificationStatus = signal<NativeNotificationStatus | null>(null);
  readonly offerNotificationPermission = signal(false);
  readonly restoreReport = signal<NativeResults['restore'] | null>(null);
  readonly progressError = signal(false);
  readonly loading = computed(() => this.sync.hostAccess() && !!this.sync.operation() &&
    !(this.sync.activeOperation()?.active && this.sync.activeOperation()?.background));
  readonly waitingForCancellation = signal<string | null>(null);
  readonly backupVerified = signal(false);
  readonly cloudBusy = computed(() => this.sync.busy() || this.sync.datasetBusy() || !this.sync.networkEligible());
  readonly hasLocalConnection = computed(() => !!this.sync.account() || this.sync.connectionStatus() === 'UNVERIFIED');
  readonly notificationPending = signal(false);
  private notificationSequence = 0;
  private notificationOperation?: string;
  private shownOperation?: string;
  private hiddenOperation?: string;
  readonly screen = signal<'restore' | 'conflict' | 'recovery' | 'rotation' | 'setup' | 'reset' | 'resume' | 'abandon' | 'settings' | 'unlock' | 'disconnect'>('restore');
  readonly localReview = signal<BackupEntry | null>(null);
  readonly nativeConflict = signal<string | null>(null);
  readonly conflictDetails = signal<RestoreReview | null>(null);
  readonly comparingHead = signal(false);
  readonly resetReview: WritableSignal<NativeResults['reviewReset'] | null> = signal(null);
  readonly resetBiometricAvailability = signal<NativeBiometricAvailability>('HIDDEN');
  readonly resetBiometricPending = signal(false);
  readonly resetBiometricProof = signal<string | undefined>(undefined);
  readonly resetUsesBiometrics = signal(false);
  private biometricReviewOwner?: AbortController;
  readonly scheduleDraft = linkedSignal(() => this.sync.schedule());
  readonly preferences = signal<NativePreferences | null>(null);
  readonly sizeDraft = signal('');
  readonly retentionDraft = signal('');
  readonly retentionConsent = linkedSignal({
    source: () => [this.retentionDraft(), this.sync.session(), this.sync.hostAccess(), this.preferences()],
    computation: () => false as boolean,
  });
  private retentionApproval?: { count: string; accountId: string };
  private preferencesAccount?: string;
  readonly dialogError = signal<SyncErrorCode | null>(null);
  readonly retryReview = signal<(() => Promise<void>) | null>(null);
  readonly nativePasswordRules = signal<readonly PasswordRule[] | null>(null);
  private readonly nativePolicy = signal<{ rules?: readonly PasswordRule[]; minimumLength?: number | null;
    maximumLength?: number | null } | null>(null);
  private pendingReview?: { file: BackupEntry; current: boolean; accountId: string };
  private pendingBackup?: 'sync' | 'backup';
  readonly emptyReview = signal(false);
  private reviewedNewPassword?: BackupEntry;
  private work?: DialogWork;
  private automaticAccount?: string;
  private stopViewportTracking?: () => void;
  private dialogOpener?: HTMLElement;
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
      case 'recovery': return 'recoveryTitle';
      case 'settings': return 'settings';
      case 'unlock': return 'unlock';
      case 'disconnect': return 'disconnect';
    }
  });
  readonly passwordRules = computed(() => {
    const policy = this.sync.config.passwordPolicy;
    if (this.sync.platform !== 'android') return passwordFailures(this.nextPassword(), policy);
    return [...new Set([...(this.nativePasswordRules() ?? []), ...(policy ? passwordFailures(this.nextPassword(), policy) : [])])];
  });
  readonly displayedRules = computed<readonly PasswordRule[]>(() => {
    if (this.sync.platform === 'android') {
      const policy = this.sync.config.passwordPolicy;
      return [...new Set([...(this.nativePolicy()?.rules ?? []), ...(policy ? configuredPasswordRules(policy) : []), ...this.passwordRules()])];
    }
    return configuredPasswordRules(this.sync.config.passwordPolicy);
  });
  readonly requiresNewPassword = computed(() => this.screen() === 'rotation' || this.screen() === 'setup'
    || (this.screen() === 'reset' && this.resetReview()?.pending === false));
  readonly nativePasswordChecked = computed(() => this.nativePasswordRules() !== null
    && this.validatedSession() === this.sync.account()?.id);
  readonly canAbandonUpload = computed(() => this.sync.platform === 'android'
    ? this.sync.error() === 'pending-upload' && !this.sync.androidControls().resetPending
    : this.sync.canAbandonBrowserUpload());
  readonly pendingRecoveryMessage = computed<SyncMessage>(() => {
    switch (this.sync.browserUploadRecovery()) {
      case 'abandonable': return 'pendingAbandonable';
      case 'missing': return 'pendingMissing';
      case 'different-file': return 'pendingDifferentFile';
      case 'unreadable': return 'pendingUnreadable';
      default: return 'pendingRecoveryHelp';
    }
  });
  readonly canConfirm = computed(() => (this.screen() === 'settings' || this.screen() === 'disconnect'
    ? this.sync.localSettingsAvailable() : !this.cloudBusy())
    && this.sync.hostAccess() && this.screen() !== 'recovery' && !this.retryReview()
    && (this.screen() !== 'abandon' || this.sync.platform === 'android' || this.sync.canAbandonBrowserUpload())
    && (this.screen() !== 'reset' || (!!this.resetReview() && !this.resetBiometricPending() &&
      (!this.resetUsesBiometrics() || (!!this.resetBiometricProof() && this.resetBiometricAvailability() !== 'DISABLED'))))
    && (this.screen() !== 'rotation' || !!this.password() || this.sync.hasSessionPassword())
    && (this.screen() !== 'unlock' || !!this.password())
    && (!this.requiresNewPassword() || (!!this.nextPassword()
      && this.nextPassword() === this.confirmation() && !this.passwordRules().length
      && (this.sync.platform !== 'android' || this.nativePasswordChecked()))));
  readonly locale = computed<SyncLanguage>(() => {
    const language = this.language().toLowerCase().split('-')[0];
    return language === 'en' || language === 'ta' || language === 'sa' ? language : this.fallbackLanguage();
  });
  readonly passwordRuleRows = computed(() => this.displayedRules().map(rule => ({
    label: this.text(rule) + (rule === 'length' ? this.lengthRange() : ''),
    passed: !!this.nextPassword() && (this.sync.platform !== 'android' || this.nativePasswordChecked()) && !this.passwordRules().includes(rule),
  })));

  readonly theme = computed(() => {
    const mode = this.themeMode() ?? this.sync.config.theme ?? 'host';
    return mode === 'host' ? this.sync.config.hostTheme?.() ?? 'system' : mode;
  });

  constructor() {
    this.destroy.onDestroy(() => {
      this.dismiss(false);
    });
    let session = this.sync.session();
    effect(() => {
      const next = this.sync.session();
      const allowed = this.sync.hostAccess();
      if (this.rendered() && (!allowed || (this.work && session !== next && this.work.session !== next))) {
        untracked(() => {
          this.automaticAccount = undefined;
          this.dismiss(false);
        });
      }
      if (session !== next) this.automaticAccount = undefined;
      if (session !== next || !allowed) {
        this.backupVerified.set(false);
        this.notificationSequence++;
        this.notificationStatus.set(null);
        this.notificationPending.set(false);
        this.restoreReport.set(null);
        this.offerNotificationPermission.set(false);
        this.notificationOperation = undefined;
      }
      session = next;
    });
    effect(() => {
      if (this.rendered() && this.sync.account() && !this.sync.historyStale() && !this.sync.operation()) {
        if (!this.sync.busy() && this.sync.networkEligible()) untracked(() => void this.offerHead().catch(() => undefined));
      }
    });
    effect(() => {
      const operation = this.sync.activeOperation();
      if (!this.rendered()) return;
      untracked(() => {
        if (!operation || !operation.active || operation.minimized) this.progressDialog().nativeElement.close();
        if (operation?.platform !== 'android' || !operation.active || !operation.background || operation.type === 'DISCOVERY') return;
        if (this.dialogVisible() && this.ownsOperationDialog(operation)) this.hideOperationDialog();
        if (operation.minimized) {
          this.offerNotifications(operation.id);
        } else if (operation.id !== this.shownOperation && operation.id !== this.hiddenOperation && !this.dialogVisible()) {
          this.openProgress(operation);
        }
      });
    });
    afterNextRender(() => {
      this.rendered.set(true);
      const document = this.dialog().nativeElement.ownerDocument;
      const refreshNotifications = () => {
        if (!document.hidden && this.notificationStatus() && !this.notificationPending()) void this.loadNotificationStatus();
      };
      document.addEventListener('visibilitychange', refreshNotifications);
      document.defaultView?.addEventListener('focus', refreshNotifications);
      this.destroy.onDestroy(() => {
        document.removeEventListener('visibilitychange', refreshNotifications);
        document.defaultView?.removeEventListener('focus', refreshNotifications);
      });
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
    const account = this.sync.account()?.id;
    if (this.destroy.destroyed || !account || this.automaticAccount === account || this.dialog().nativeElement.open) return;
    const file = this.sync.claimHeadReview();
    this.automaticAccount = account;
    if (!file) return;
    if (this.sync.platform !== 'android') return this.review(file, true, file);
    const work = this.startWork();
    work.discoveringNativeOffer = true;
    try {
      const offer = await this.sync.androidAction('discoverOffer', {}, work.controller.signal);
      if (!offer || !this.owns(work)) return;
      work.automatic = offer.file;
      work.nativeOffer = offer.kind;
      if (offer.kind === 'unlock') {
        this.pendingBackup = undefined;
        this.pendingReview = { file: offer.file, current: true, accountId: account };
        this.openDialog('unlock');
      } else {
        await this.review(offer.file, true, offer.file, work);
      }
    } catch (error) {
      if (this.owns(work)) this.sync.releaseHeadReview(account);
      throw error;
    } finally {
      work.discoveringNativeOffer = false;
    }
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
    const policy = this.sync.config.passwordPolicy;
    const native = this.nativePolicy();
    const min = native ? Math.max(native.minimumLength ?? 0, policy ? policy.minimumLength ?? 12 : 0)
      : policy?.minimumLength ?? (this.sync.platform === 'android' ? undefined : 12);
    const max = native ? Math.min(native.maximumLength ?? Infinity, policy ? policy.maximumLength ?? 1024 : Infinity)
      : policy?.maximumLength ?? (this.sync.platform === 'android' ? undefined : 1024);
    const boundedMax = max !== Infinity ? max : undefined;
    if (min && boundedMax) return ` (${min}–${boundedMax})`;
    return min ? ` (≥${min})` : boundedMax ? ` (≤${boundedMax})` : '';
  }

  busyLabel(): SyncMessage {
    const operation = this.sync.activeOperation();
    if (operation?.id === this.waitingForCancellation()) return 'cancelling';
    if (operation?.platform === 'android' && operation.active && operation.stage) return this.operationLabel(operation);
    return this.requestLabel();
  }

  private requestLabel(): SyncMessage {
    const activity = this.sync.activity();
    if (activity) return backupActivityMessage(activity);
    switch (this.sync.operation()) {
      case 'backup': return 'workingBackup';
      case 'preview': return 'workingPreview';
      case 'restore': return 'workingRestore';
      case 'connect': return 'connecting';
      case 'refresh': return 'workingConnection';
      default: return 'busy';
    }
  }

  text(key: SyncMessage): string {
    return this.translations()[key] ?? syncMessages[key][{ en: 0, ta: 1, sa: 2 }[this.locale()]];
  }

  errorText(): string | null {
    const error = this.dialogVisible() ? this.dialogError() : this.sync.error();
    if ((error === 'conflict' || error === 'pending-upload') && this.sync.browserUploadRecovery()) {
      return this.dialogVisible() && this.screen() === 'recovery' ? null : this.text(this.pendingRecoveryMessage());
    }
    return error ? this.text(errorKeys[error]) : null;
  }

  perform(action: () => Promise<void>): void {
    this.backupVerified.set(false);
    if (this.dialogVisible()) this.dialogError.set(null);
    const result = action();
    const work = this.work;
    void result.catch(error => {
      if (work && this.owns(work) && this.dialogVisible()) {
        this.dialogError.set(error instanceof DropboxSyncError ? error.code : 'provider');
      }
    });
  }

  stopLoading(): void {
    const operation = this.sync.activeOperation();
    if (!operation?.canCancel || this.waitingForCancellation() === operation.id) return;
    this.waitingForCancellation.set(operation.id);
    void this.sync.cancelOperation(operation.id).then(accepted => {
      if (!accepted && this.waitingForCancellation() === operation.id) this.waitingForCancellation.set(null);
    }).catch(() => {
      if (this.waitingForCancellation() === operation.id) this.waitingForCancellation.set(null);
    });
  }

  private startWork(automatic?: BackupEntry): DialogWork {
    this.rememberDialogOpener();
    this.work?.controller.abort();
    const work = { controller: new AbortController(), accountId: this.sync.account()?.id,
      session: this.sync.session(), automatic };
    this.work = work;
    this.retryReview.set(null);
    return work;
  }

  private owns(work: DialogWork): boolean {
    return this.work === work && !work.controller.signal.aborted && !this.destroy.destroyed
      && this.sync.hostAccess() && this.sync.session() === work.session && this.sync.account()?.id === work.accountId;
  }

  async reviewLatest(): Promise<void> {
    const work = this.work ?? this.startWork();
    await this.sync.refresh();
    if (!this.owns(work)) return;
    const head = this.sync.history()[0];
    if (head) await this.review(head, true, undefined, work);
  }

  async review(file: BackupEntry, current = false, automatic?: BackupEntry, existingWork?: DialogWork): Promise<void> {
    const accountId = this.sync.account()?.id;
    if (!accountId) return;
    const work = existingWork ?? this.startWork(automatic);
    this.pendingBackup = undefined;
    try {
      await this.sync.previewRestore(file, undefined, current, work.controller.signal);
      if (!this.owns(work)) return;
      this.retryReview.set(null);
      this.comparingHead.set(current);
      this.openDialog('restore');
    } catch (error) {
      if (!this.owns(work)) return;
      if (!this.needsPassword(error)) {
        if (automatic) this.sync.releaseHeadReview(accountId);
        throw error;
      }
      this.pendingReview = { file, current, accountId };
      this.retryReview.set(null);
      this.openDialog('unlock');
    }
  }

  async requestBackup(force: boolean): Promise<void> {
    const accountId = this.sync.account()?.id;
    if (!accountId) return;
    const work = this.startWork();
    if (this.sync.historyStale()) {
      this.openDialog('recovery');
      await this.sync.refresh();
      if (!this.owns(work) || this.sync.historyStale()) return;
    }
    const recovery = this.sync.browserRecovery();
    if (recovery && await this.recoverBackup(work, new DropboxSyncError(recovery))) return;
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
      const before = this.sync.lastUploaded();
      await (force ? this.sync.createBackup(undefined, undefined, work.controller.signal)
        : this.sync.syncNow(undefined, undefined, work.controller.signal));
      if (this.owns(work) && this.sync.lastUploaded() && this.sync.lastUploaded() !== before) this.backupVerified.set(true);
      if (this.owns(work) && this.screen() === 'recovery' && this.dialogVisible()) this.dismiss();
    } catch (error) {
      if (!this.owns(work)) return;
      if (await this.recoverBackup(work, error)) return;
      if (!this.needsPassword(error)) throw error;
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

  private async recoverBackup(work: DialogWork, error: unknown, setup = false): Promise<boolean> {
    if (!(error instanceof DropboxSyncError) || (error.code !== 'conflict' && error.code !== 'pending-upload' &&
        !(setup && this.sync.platform === 'android' && error.code === 'password-required'))) return false;
    // Existing typed native reset/restore paths keep their own recovery controls.
    if (this.sync.platform === 'android' && !setup) return false;
    this.clearPasswordFields();
    this.pendingBackup = undefined;
    this.emptyReview.set(false);
    this.reviewedNewPassword = undefined;
    this.openDialog('recovery');
    if (this.sync.platform === 'android') {
      await this.refreshRecovery();
      return true;
    }
    if (error.code === 'conflict' && this.sync.browserRecovery() !== 'pending-upload' && !this.sync.historyStale()) {
      const head = this.sync.history()[0];
      if (head) await this.review(head, true, undefined, work);
    }
    return true;
  }

  async refreshRecovery(): Promise<void> {
    const work = this.work;
    if (!work || !this.owns(work)) return;
    await this.sync.refresh();
    if (!this.owns(work)) return;
    const head = this.sync.history()[0];
    if (head && this.sync.browserRecovery() !== 'pending-upload') {
      if (this.sync.platform === 'android' && this.androidPassword() && this.sync.passwordStatus() === 'REQUIRED') {
        this.pendingReview = { file: head, current: true, accountId: work.accountId! };
        this.openDialog('unlock');
      } else if (this.sync.capabilities.hostRestore || this.sync.androidControls().restore) await this.review(head, true, undefined, work);
    } else if (!head && !this.sync.browserRecovery() && !this.sync.historyStale()) this.dismiss();
  }

  async reviewEmptyHistory(): Promise<void> {
    const work = this.work;
    if (!work || !this.owns(work)) return;
    await this.sync.reviewEmptyBackupHistory(work.controller.signal);
    if (!this.owns(work)) return;
    this.emptyReview.set(true);
    if (this.sync.config.passwordProtection && !this.sync.hasSessionPassword()) this.openDialog('setup');
    else this.openDialog('conflict');
  }

  private needsPassword(error: unknown): boolean {
    return error instanceof DropboxSyncError && (error.code === 'password-required' || error.code === 'wrong-password');
  }

  async reviewLocal(file: BackupEntry): Promise<void> {
    const work = this.work ?? this.startWork();
    try {
      await this.sync.reviewKeepLocal(file, work.controller.signal);
    } catch (error) {
      if (this.owns(work) && this.dialogVisible()) this.retryReview.set(() => this.reviewLatest());
      throw error;
    }
    if (!this.owns(work)) return;
    this.retryReview.set(null);
    this.localReview.set(file);
    this.openDialog('conflict');
  }

  async reviewCurrentLocal(): Promise<void> {
    const file = this.sync.restoreFile();
    if (file) await this.reviewLocal(file);
  }

  async reviewAndroidConflict(): Promise<void> {
    const work = this.work ?? this.startWork();
    const review = await this.sync.androidAction('check', {}, work.controller.signal);
    if (!this.owns(work)) return;
    this.retryReview.set(null);
    if (!review.ticket || !review.remote) return;
    this.localReview.set(review.remote);
    this.nativeConflict.set(review.ticket);
    this.conflictDetails.set(review.details ?? null);
    this.openDialog('conflict');
  }

  async reviewPasswordReset(): Promise<void> {
    const work = this.work ?? this.startWork();
    this.clearResetBiometrics();
    const review = await this.sync.androidAction('reviewReset', {}, work.controller.signal);
    if (!this.owns(work)) return;
    this.retryReview.set(null);
    this.resetReview.set(review);
    this.openDialog('reset');
    if (review.biometric && review.biometric !== 'HIDDEN' && !review.pending) {
      const owner = new AbortController();
      this.biometricReviewOwner = owner;
      this.resetBiometricAvailability.set(review.biometric);
      void this.sync.observeAndroidBiometricReset(review.ticket, status => {
        if (this.owns(work) && this.biometricReviewOwner === owner) this.resetBiometricAvailability.set(status);
      }, AbortSignal.any([owner.signal, work.controller.signal])).catch(() => {
        if (this.owns(work) && this.biometricReviewOwner === owner) this.resetBiometricAvailability.set('UNAVAILABLE');
      });
    }
  }

  async authenticateReset(): Promise<void> {
    const work = this.work;
    const review = this.resetReview();
    const owner = this.biometricReviewOwner;
    if (!work || !review || !owner || !this.owns(work) || this.resetBiometricPending() ||
        this.resetBiometricAvailability() !== 'AVAILABLE' || this.resetBiometricProof()) return;
    this.resetUsesBiometrics.set(true);
    this.resetBiometricPending.set(true);
    try {
      const id = await this.sync.authenticateAndroidBiometricReset(review.ticket, crypto.randomUUID(),
        this.text('biometricReset'), this.text('cancel'), AbortSignal.any([owner.signal, work.controller.signal]), retired => {
          if (this.owns(work) && this.biometricReviewOwner === owner && this.resetBiometricProof() === retired) {
            this.resetBiometricProof.set(undefined);
          }
        });
      if (this.owns(work) && this.biometricReviewOwner === owner) this.resetBiometricProof.set(id);
    } catch (error) {
      if (this.owns(work) && this.biometricReviewOwner === owner &&
          !(error instanceof DropboxSyncError && error.code === 'cancelled')) {
        this.dialogError.set(error instanceof DropboxSyncError ? error.code : 'provider');
      }
    } finally { if (this.biometricReviewOwner === owner) this.resetBiometricPending.set(false); }
  }

  private clearResetBiometrics(): void {
    this.biometricReviewOwner?.abort();
    this.biometricReviewOwner = undefined;
    this.resetBiometricProof.set(undefined);
    this.resetBiometricPending.set(false);
    this.resetBiometricAvailability.set('HIDDEN');
  }

  async unlock(): Promise<void> {
    const review = this.pendingReview;
    const work = this.work;
    if (!review || !work || !this.owns(work)) return;
    const password = this.password();
    const nativeCurrent = this.sync.platform === 'android' && review.current;
    const backup = this.pendingBackup;
    try {
      if (nativeCurrent) {
        await this.sync.androidAction('unlockHead', {
          fileId: review.file.id, revision: review.file.revision, contentHash: review.file.contentHash, password,
        }, work.controller.signal);
        if (!this.owns(work)) return;
        if (backup) {
          this.clearPasswordFields();
          await (backup === 'backup' ? this.sync.createBackup(undefined, undefined, work.controller.signal)
            : this.sync.syncNow(undefined, undefined, work.controller.signal));
          if (this.owns(work)) this.dismiss();
          return;
        }
      }
      await this.sync.previewRestore(review.file, nativeCurrent ? undefined : password, review.current, work.controller.signal);
    } catch (error) {
      if (this.owns(work) && error instanceof DropboxSyncError && error.code === 'conflict') {
        this.clearPasswordFields();
        this.retryReview.set(() => this.refreshReview(work, review.file, review.current, backup));
      }
      throw error;
    }
    if (!this.owns(work)) return;
    this.comparingHead.set(review.current);
    this.clearPasswordFields();
    this.pendingReview = undefined;
    this.pendingBackup = undefined;
    this.openDialog('restore');
  }

  private async refreshReview(work: DialogWork, file: BackupEntry, current: boolean, backup?: 'sync' | 'backup'): Promise<void> {
    await this.sync.refresh();
    if (!this.owns(work)) return;
    if (backup && this.sync.platform === 'android') {
      const head = this.sync.history()[0];
      if (!head) throw new DropboxSyncError('conflict');
      const accountId = this.sync.account()?.id;
      if (!accountId) return;
      this.pendingReview = { file: head, current: true, accountId };
      this.retryReview.set(null);
      return;
    }
    const selected = current ? this.sync.history()[0] : this.sync.history().find(entry => entry.id === file.id
      && entry.revision === file.revision && entry.contentHash === file.contentHash);
    if (!selected) throw new DropboxSyncError('conflict');
    await this.review(selected, current, work.automatic, work);
  }

  setFrequency(value: string): void {
    if (value === 'off' || value === 'manual' || value === 'daily' || value === 'weekly') {
      this.scheduleDraft.update(schedule => ({ ...schedule, frequency: value }));
    }
  }

  setNetwork(value: string): void {
    if (value === 'connected' || value === 'metered' || value === 'unmetered' || value === 'wifi') {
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
    const generation = this.sync.session();
    const work = this.work;
    const remainsCurrent = () => this.validationSequence === sequence && this.nextPassword() === value &&
      this.sync.session() === generation && this.sync.account()?.id === session && !!work && this.owns(work);
    const labels: Record<string, PasswordRule> = {
      UPPERCASE: 'uppercase', LOWERCASE: 'lowercase', NUMBER: 'number',
      SPECIAL_CHARACTER: 'special', WEAK_PASSWORD: 'weak',
    };
    try {
      const validation = await this.sync.validateAndroidBackupPassword(value, this.work?.controller.signal);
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
    const work = this.work ?? this.startWork();
    const draft: SyncSchedule = this.scheduleDraft();
    if (this.sync.platform === 'android') await this.sync.setAndroidSchedule(draft, work.controller.signal);
    else this.sync.setForegroundSchedule(draft);
    if (this.owns(work)) this.dismiss();
  }

  async loadPreferences(): Promise<void> {
    this.clearPreferences();
    const work = this.work ?? this.startWork();
    const preferences = await this.sync.androidAction('preferences', {}, work.controller.signal);
    if (this.owns(work)) this.applyPreferences(preferences, work.accountId);
  }

  private applyPreferences(value: NativePreferences, accountId: string | undefined): void {
    this.clearRetentionConsent();
    this.preferencesAccount = accountId;
    this.preferences.set(value);
    this.sizeDraft.set(value.maxBackupBytes?.toString() ?? '');
    this.retentionDraft.set(value.retentionCount?.toString() ?? '');
  }

  async saveSize(): Promise<void> {
    const work = this.work;
    if (!work || !this.owns(work) || this.preferencesAccount !== work.accountId
        || !this.sync.config.showAndroidSizeSettings || !this.preferences()?.showSize) {
      throw new DropboxSyncError('unsupported-platform');
    }
    const bytes = this.sizeDraft() ? Number(this.sizeDraft()) : null;
    if (bytes !== null && (!Number.isSafeInteger(bytes) || bytes < 1)) throw new DropboxSyncError('configuration');
    const value = await this.sync.androidAction('sizeLimit', { bytes }, work.controller.signal);
    if (this.owns(work)) this.applyPreferences(value, work.accountId);
  }

  setRetentionDraft(value: string): void {
    this.clearRetentionConsent();
    this.retentionDraft.set(value);
  }

  setRetentionConsent(checked: boolean): void {
    const accountId = this.sync.account()?.id;
    this.clearRetentionConsent();
    if (checked && accountId && this.sync.hostAccess() && this.preferencesAccount === accountId
        && this.sync.config.showAndroidRetentionSettings && this.preferences()?.showRetention) {
      this.retentionApproval = { count: this.retentionDraft(), accountId };
      this.retentionConsent.set(true);
    }
  }

  private clearRetentionConsent(): void {
    this.retentionApproval = undefined;
    this.retentionConsent.set(false);
  }

  private clearPreferences(): void {
    this.clearRetentionConsent();
    this.preferencesAccount = undefined;
    this.preferences.set(null);
    this.sizeDraft.set('');
    this.retentionDraft.set('');
  }

  async saveRetention(): Promise<void> {
    const work = this.work;
    const approval = this.retentionConsent() ? this.retentionApproval : undefined;
    this.clearRetentionConsent();
    if (!work || !this.owns(work) || this.preferencesAccount !== work.accountId
        || !this.sync.config.showAndroidRetentionSettings || !this.preferences()?.showRetention) {
      throw new DropboxSyncError('unsupported-platform');
    }
    const count = this.retentionDraft() ? Number(this.retentionDraft()) : null;
    if (!approval || approval.accountId !== work.accountId || approval.count !== this.retentionDraft()
        || (count !== null && (!Number.isSafeInteger(count) || count < 1))) {
      throw new DropboxSyncError('configuration');
    }
    const value = await this.sync.androidAction('retention', { count, consent: true }, work.controller.signal);
    if (this.owns(work)) this.applyPreferences(value, work.accountId);
  }

  async positiveAction(): Promise<void> {
    if (!this.canConfirm()) return;
    const work = this.work;
    if (!work || !this.owns(work)) return;
    const screen = this.screen();
    if (screen === 'settings') return this.saveSchedule();
    if (screen === 'unlock') return this.unlock();
    if (screen === 'disconnect') return this.disconnect();
    if (screen === 'rotation' || screen === 'setup' || screen === 'reset') {
      const old = this.password();
      const next = this.nextPassword();
      const confirmation = this.confirmation();
      const before = this.sync.lastUploaded();
      try {
        if (screen === 'reset') {
          const review = this.resetReview();
          const biometricProof = this.resetBiometricProof();
          if (!review || (this.resetUsesBiometrics() && (!biometricProof || review.pending))) return;
          this.resetReview.set(null);
          await this.sync.androidAction('confirmReset', { ticket: review.ticket, consent: true,
            ...(!review.pending ? { password: next, confirmation, ...(biometricProof ? { biometricProof } : {}) } : {}) }, work.controller.signal);
        } else if (screen === 'setup') {
          // The native facade may create and verify the first backup as part of password creation.
          if (this.sync.platform === 'android') await this.sync.setAndroidBackupPassword('create', next, confirmation, work.controller.signal);
          else if (this.emptyReview()) await this.sync.createBackupAfterEmptyReview(next, confirmation, work.controller.signal);
          else if (this.reviewedNewPassword) await this.sync.keepLocal(this.reviewedNewPassword, next, confirmation, work.controller.signal);
          else if (this.pendingBackup === 'sync') await this.sync.syncNow(next, confirmation, work.controller.signal);
          else if (this.pendingBackup === 'backup') await this.sync.createBackup(next, confirmation, work.controller.signal);
          else await this.sync.setBrowserSessionPassword(next, confirmation, work.controller.signal);
        }
        else await this.sync.rotatePassword(old, next, confirmation, work.controller.signal);
        if (this.owns(work)) {
          if (this.sync.lastUploaded() && this.sync.lastUploaded() !== before) this.backupVerified.set(true);
          this.dismiss();
        }
      } catch (error) {
        if (screen === 'setup' && this.owns(work) && await this.recoverBackup(work, error, true)) return;
        if (screen === 'reset' && this.owns(work)) this.retryReview.set(() => this.reviewPasswordReset());
        throw error;
      }
    } else if (screen === 'conflict') {
      const file = this.localReview();
      const nativeTicket = this.nativeConflict();
      const before = this.sync.lastUploaded();
      this.localReview.set(null);
      this.nativeConflict.set(null);
      this.conflictDetails.set(null);
      try {
        if (nativeTicket) await this.sync.androidAction('keepLocal', { ticket: nativeTicket, consent: true }, work.controller.signal);
        else if (this.emptyReview()) await this.sync.createBackupAfterEmptyReview(undefined, undefined, work.controller.signal);
        else if (file) await this.sync.keepLocal(file, undefined, undefined, work.controller.signal);
      } catch (error) {
        if (this.owns(work) && !nativeTicket && await this.recoverBackup(work, error)) return;
        if (this.owns(work) && !nativeTicket && file && this.needsPassword(error)) {
          await this.review(file, true, undefined, work);
          if (this.owns(work) && this.screen() === 'restore' && !this.sync.hasSessionPassword()) {
            await this.sync.reviewKeepLocal(file, work.controller.signal);
            if (!this.owns(work)) return;
            this.reviewedNewPassword = file;
            this.openDialog('setup');
          }
          return;
        }
        if (this.owns(work)) this.retryReview.set(() => nativeTicket ? this.reviewAndroidConflict() : this.reviewLatest());
        throw error;
      }
      if (this.owns(work) && this.sync.lastUploaded() && this.sync.lastUploaded() !== before) this.backupVerified.set(true);
    } else if (screen === 'resume') {
      try {
        await this.sync.androidAction('resumeReset', { consent: true }, work.controller.signal);
      } catch (error) {
        if (this.owns(work) && error instanceof DropboxSyncError && error.code === 'conflict') {
          this.retryReview.set(() => this.reviewPasswordReset());
        }
        throw error;
      }
    } else if (screen === 'abandon') {
      if (this.sync.platform === 'android') await this.sync.androidAction('abandonUpload', { consent: true }, work.controller.signal);
      else {
        try {
          await this.sync.abandonBrowserUpload(true, work.controller.signal);
        } catch (error) {
          if (this.owns(work) && error instanceof DropboxSyncError && error.code === 'conflict') {
            this.openDialog('recovery');
            return;
          }
          throw error;
        }
      }
    } else {
      return this.applyRestore('replace');
    }
    if (this.owns(work)) this.dismiss();
  }

  async merge(): Promise<void> {
    await this.applyRestore('merge');
  }

  private async applyRestore(mode: 'replace' | 'merge'): Promise<void> {
    const work = this.work;
    const file = this.sync.restoreFile();
    const current = this.comparingHead();
    if (!work || !file || !this.owns(work)) return;
    try {
      await this.sync.restore(mode, work.controller.signal);
      if (this.owns(work)) this.dismiss();
    } catch (error) {
      if (this.owns(work)) this.retryReview.set(() => this.refreshReview(work, file, current));
      throw error;
    }
  }

  cancelTransfer(): void {
    if (this.sync.platform === 'android') {
      const operation = this.sync.activeOperation();
      if (operation?.canCancel) void this.stopProgress(operation.id);
      else if (!this.sync.nativeOperationSubmitted()) this.sync.cancel();
      return;
    }
    if (this.sync.nativeOperationSubmitted()) return;
    if (this.sync.operation() === 'preview' && this.work) this.dismiss();
    else this.sync.cancel();
  }

  requestDismiss(): void {
    if (!this.sync.nativeOperationSubmitted()) this.dismiss();
  }

  onDialogClosed(): void {
    if (this.dialogVisible() && !this.dialog().nativeElement.open) this.dismiss();
  }

  dismiss(deliberate = true): void {
    const work = this.work;
    const opener = this.dialogOpener;
    this.dialogOpener = undefined;
    this.work = undefined;
    work?.controller.abort();
    this.stopViewportTracking?.();
    this.stopViewportTracking = undefined;
    if (work?.accountId && work.session === this.sync.session()) {
      if (!deliberate && (work.automatic || work.discoveringNativeOffer)) this.sync.releaseHeadReview(work.accountId);
      if (deliberate && work.automatic && work.nativeOffer) {
        this.sync.dismissAndroidOffer(work.automatic, work.nativeOffer, work.accountId);
      }
    }
    if (!this.destroy.destroyed) this.dialog().nativeElement.close();
    this.dialogVisible.set(false);
    this.dialogError.set(null);
    this.retryReview.set(null);
    this.clearPreferences();
    this.scheduleDraft.set(this.sync.schedule());
    if (work) this.sync.dismissRestore(work.controller.signal);
    this.localReview.set(null);
    this.nativeConflict.set(null);
    this.conflictDetails.set(null);
    this.comparingHead.set(false);
    this.resetReview.set(null);
    this.clearResetBiometrics();
    this.resetUsesBiometrics.set(false);
    this.pendingReview = undefined;
    this.pendingBackup = undefined;
    this.emptyReview.set(false);
    this.reviewedNewPassword = undefined;
    this.clearPasswordFields();
    restoreBackupDialogFocus(opener, () => !this.work && !this.destroy.destroyed && this.sync.hostAccess());
  }

  private rememberDialogOpener(): void {
    if (!this.rendered() || this.dialogVisible()) return;
    const host = this.dialog().nativeElement.parentElement;
    if (host) this.dialogOpener = backupDialogOpener(host) ?? this.dialogOpener;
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
    if (!this.work || !this.owns(this.work)) this.startWork();
    this.dialogError.set(null);
    this.screen.set(screen);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) {
      this.rememberDialogOpener();
      dialog.showModal();
      this.stopViewportTracking = trackBackupDialogViewport(dialog);
    }
    else requestAnimationFrame(() => {
      if (dialog.open && this.screen() === screen) dialog.querySelector<HTMLElement>('h3')?.focus();
    });
    this.dialogVisible.set(true);
    if (screen === 'settings' && this.sync.platform === 'android') void this.loadNotificationStatus();
    if (this.sync.platform === 'android' && this.requiresNewPassword()) {
      this.validationTimer = setTimeout(() => void this.validateNativePassword(), 0);
    }
  }

  private async loadNotificationStatus(action: 'status' | 'request' | 'settings' = 'status'): Promise<void> {
    const session = this.sync.session();
    const sequence = ++this.notificationSequence;
    const current = () => !this.destroy.destroyed && this.sync.hostAccess()
      && session === this.sync.session() && sequence === this.notificationSequence;
    try {
      const status = await this.sync.androidNotifications(action);
      if (current()) this.notificationStatus.set(status);
    } catch {
      if (current()) this.notificationStatus.set(null);
    }
  }

  notificationAction(action: 'request' | 'settings'): void {
    if (this.notificationPending()) return;
    this.offerNotificationPermission.set(false);
    this.notificationPending.set(true);
    const session = this.sync.session();
    void this.loadNotificationStatus(action).finally(() => {
      if (!this.destroy.destroyed && session === this.sync.session()) this.notificationPending.set(false);
    });
  }

  private offerNotifications(id: string): void {
    if (this.notificationOperation === id) return;
    this.notificationOperation = id;
    this.offerNotificationPermission.set(true);
    if (!this.notificationPending()) void this.loadNotificationStatus();
  }

  private ownsOperationDialog(operation: DropboxOperationState): boolean {
    const action = this.sync.operation();
    switch (this.screen()) {
      case 'restore': return action === 'restore' && operation.type === 'RESTORE';
      case 'setup': return action === 'password' && operation.type === 'PASSWORD_SETUP';
      case 'unlock': return (action === 'unlockHead' || action === 'password') && operation.type === 'PASSWORD_SETUP';
      case 'rotation': return action === 'password' && operation.type === 'PASSWORD_ROTATION';
      case 'reset': return action === 'confirmReset' && operation.type === 'PASSWORD_RESET';
      case 'resume': return action === 'resumeReset' && operation.type === 'PASSWORD_RESET';
      case 'conflict': return action === 'keepLocal' && operation.type === 'KEEP_LOCAL';
      default: return false;
    }
  }

  private hideOperationDialog(): void {
    this.dialogVisible.set(false);
    this.dialog().nativeElement.close();
    this.stopViewportTracking?.();
    this.stopViewportTracking = undefined;
    this.clearPasswordFields();
  }

  openProgress(operation: DropboxOperationState, reopen = false): void {
    this.progressError.set(false);
    this.shownOperation = operation.id;
    this.hiddenOperation = undefined;
    if (reopen && operation.platform === 'android' && operation.active && operation.minimized) {
      void this.sync.minimizeOperation(operation.id, false).then(accepted => {
        if (accepted && !this.destroy.destroyed && this.sync.activeOperation()?.id === operation.id) {
          this.progressDialog().nativeElement.showModal();
        }
      }).catch(() => this.progressError.set(true));
      return;
    }
    const dialog = this.progressDialog().nativeElement;
    if (!dialog.open) dialog.showModal();
  }

  async hideProgress(operation?: DropboxOperationState, background = false): Promise<void> {
    this.hiddenOperation = operation?.id;
    this.progressDialog().nativeElement.close();
    if (operation?.platform !== 'android' || !operation.active || !operation.background) return;
    try {
      await this.sync.minimizeOperation(operation.id, true);
      if (background && !this.destroy.destroyed && this.sync.activeOperation()?.id === operation.id) {
        if (this.dialogVisible() && this.ownsOperationDialog(operation)) this.hideOperationDialog();
        this.offerNotifications(operation.id);
      }
    } catch {
      if (!this.destroy.destroyed) this.progressError.set(true);
    }
  }

  async stopProgress(id: string): Promise<void> {
    try {
      this.progressError.set(!await this.sync.cancelOperation(id));
    } catch {
      this.progressError.set(true);
    }
  }

  async readRestoreReport(id: string): Promise<void> {
    try {
      const report = await this.sync.consumeNativeRestoreReport(id);
      if (!this.destroy.destroyed && this.sync.hostAccess()) this.restoreReport.set(report ?? null);
    } catch { this.progressError.set(true); }
  }

  operationLabel(operation: DropboxOperationState): SyncMessage {
    switch (operation.status) {
      case 'COMPLETED': return operation.type === 'RESTORE' ? 'restoreCompleted' : 'operationComplete';
      case 'CANCELLED': return 'cancelled';
      case 'FAILED': return 'operationFailed';
      case 'INTERRUPTED': return 'operationInterrupted';
      case 'RECOVERY_REQUIRED': return operation.error === 'PENDING_UPLOAD' ? 'uploadNeedsVerification' : 'operationFailed';
      case 'REVIEW_REQUIRED': return 'preview';
      case 'WAITING_FOR_NETWORK': return operation.error === 'RATE_LIMITED' ? 'waitingRetry'
        : operation.canCancel ? 'waitingNetwork' : 'manualNetworkUnavailable';
    }
    switch (operation.stage) {
      case 'PREPARING': return 'workingBackup';
      case 'COMPRESSING': return 'compressing';
      case 'ENCRYPTING':
      case 'PROTECTING': return 'encrypting';
      case 'UPLOADING': return 'uploading';
      case 'DOWNLOADING': return 'downloading';
      case 'VERIFYING': return 'verifying';
      case 'VALIDATING': return 'validating';
      case 'RESTORING': return 'workingRestore';
      case 'LISTING': return 'listingBackups';
      default: return this.requestLabel();
    }
  }

  percentage(operation: DropboxOperationState): number | null {
    const { bytes, total } = operation;
    if (bytes === null || total === null || !Number.isSafeInteger(bytes) || !Number.isSafeInteger(total)
        || bytes < 0 || total <= 0 || bytes > total) return null;
    return Math.round(bytes / total * 100);
  }

  formatRetry(milliseconds: number): string {
    return new Intl.NumberFormat(this.locale(), { style: 'unit', unit: 'second', unitDisplay: 'long' })
      .format(Math.ceil(milliseconds / 1000));
  }

  async disconnect(): Promise<void> {
    this.password.set('');
    this.browserConfirmation.set('');
    this.preferences.set(null);
    const work = this.work;
    await this.sync.disconnect(work?.controller.signal);
    if (this.work === work) this.dismiss();
  }
}
