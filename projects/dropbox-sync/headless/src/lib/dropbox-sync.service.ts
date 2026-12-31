import { DOCUMENT } from '@angular/common';
import { DestroyRef, InjectionToken, Provider, computed, inject, signal } from '@angular/core';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { BACKUP_DATASET_GATE, BackupActivity, INITIAL_BACKUP_HOST_ACCESS } from '@ng-ar/backup-core';
import {
  BackupEntry, DropboxAccount, DropboxOperationState, DropboxSyncConfig, DropboxSyncError, DropboxTransport,
  NativeDropboxSyncConfig, RestoreReview, SyncErrorCode,
  passwordFailures, SyncSchedule,
} from './contracts';
import { browserLimit, dropboxContentHash, encodeBackup, isProtectedBackup, openBackup } from './protocol';
import type { NativeDropboxSession, NativeState } from './native-transport';
import { BrowserJournal, UploadJournal } from './browser-journal';
import { BROWSER_TRANSPORT_FACTORY } from './browser-transport-provider';
import { NativeBackupOutcome, NativeBiometricAvailability, NativeRequests, NativeResults, NativeUploadStatus, TransferProgress } from './native-contracts';

export const DROPBOX_SYNC_CONFIG = new InjectionToken<DropboxSyncConfig>('Dropbox sync configuration');
const TRANSPORT = new InjectionToken<DropboxTransport>('Dropbox sync transport');
const MEMORY_JOURNAL = new InjectionToken<boolean>('Dropbox sync in-memory journal');
const manualSchedule: SyncSchedule = { frequency: 'manual', time: '03:00', weekday: 7, network: 'connected' };

export function provideDropboxSync(config: DropboxSyncConfig | (() => DropboxSyncConfig),
  transport?: DropboxTransport | (() => DropboxTransport), options?: { readonly memoryJournal?: boolean }): Provider[] {
  return [
    { provide: DROPBOX_SYNC_CONFIG, useFactory: typeof config === 'function' ? config : () => config },
    ...(transport ? [{ provide: TRANSPORT, useFactory: typeof transport === 'function' ? transport : () => transport }] : []),
    { provide: MEMORY_JOURNAL, useValue: !!transport && options?.memoryJournal === true },
    { provide: DropboxSyncService, useFactory: () => new DropboxSyncService() },
  ];
}

/** Register an application-owned Android dataset without a WebView data adapter. */
export function provideNativeDropboxSync(config: NativeDropboxSyncConfig | (() => NativeDropboxSyncConfig)): Provider[] {
  const unavailable = async (): Promise<never> => { throw new DropboxSyncError('unsupported-platform'); };
  return provideDropboxSync(() => ({
    ...(typeof config === 'function' ? config() : config),
    adapter: { snapshot: unavailable, preview: unavailable, applyRestore: unavailable },
  }));
}

interface ReviewedRestore {
  readonly bytes: Blob;
  readonly file: BackupEntry;
  readonly accountId: string;
  readonly revision: string;
  readonly review: RestoreReview;
  readonly listing: string;
  readonly encryptedRestoreVerified: boolean;
}

export type BrowserUploadRecovery = 'unverified' | 'abandonable' | 'missing' | 'different-file' | 'unreadable';

interface BrowserReconciliation {
  readonly files: readonly BackupEntry[];
  readonly problem?: SyncErrorCode;
}

export class DropboxSyncService {
  readonly config = inject(DROPBOX_SYNC_CONFIG);
  private readonly datasetGate = inject(BACKUP_DATASET_GATE);
  private readonly document = inject(DOCUMENT);
  private readonly overrideTransport = inject(TRANSPORT, { optional: true });
  private readonly memoryJournal = inject(MEMORY_JOURNAL, { optional: true }) ? new Map<string, string>() : undefined;
  private readonly createBrowserTransport = inject(BROWSER_TRANSPORT_FACTORY);
  private readonly accountState = signal<DropboxAccount | null>(null);
  private readonly sessionState = signal(0);
  private readonly historyState = signal<readonly BackupEntry[]>([]);
  private readonly staleState = signal(true);
  private readonly browserRecoveryState = signal<'conflict' | BrowserUploadRecovery | null>(null);
  private readonly activityState = signal<BackupActivity | null>(null);
  private readonly operationState = signal<string | null>(null);
  private readonly nativeProgressState = signal<DropboxOperationState | null>(null);
  private readonly browserOperationId = signal<string | null>(null);
  private readonly connectionStatusState = signal<NativeState['connectionStatus']>(undefined);
  private readonly networkEligibleState = signal(true);
  private readonly restoreOperationIdsState = signal<readonly string[]>([]);
  private readonly nativeSubmittedState = signal(false);
  private readonly errorState = signal<SyncErrorCode | null>(null);
  private readonly verifiedState = signal<string | null>(null);
  private readonly uploadedState = signal<BackupEntry | null>(null);
  private readonly attemptedState = signal<string | null>(null);
  private readonly restoredState = signal<string | null>(null);
  private readonly reviewState = signal<RestoreReview | null>(null);
  private readonly reviewFileState = signal<BackupEntry | null>(null);
  private readonly scheduleState = signal<SyncSchedule>(this.config.initialSchedule ?? manualSchedule, {
    equal: (left, right) => left.frequency === right.frequency && left.time === right.time
      && left.weekday === right.weekday && left.network === right.network,
  });
  private readonly pendingState = signal(false);
  private readonly passwordState = signal<string | null>(null);
  private readonly progressState = signal<TransferProgress | null>(null);
  private readonly uploadStatusState = signal<NativeUploadStatus | null>(null);
  private readonly nativeControls = signal({ restore: false, reset: false, resetPending: false });
  readonly account = this.accountState.asReadonly();
  readonly session = this.sessionState.asReadonly();
  readonly history = computed(() => this.staleState() ? [] : this.historyState());
  readonly historyStale = this.staleState.asReadonly();
  readonly browserRecovery = computed(() => {
    const state = this.browserRecoveryState();
    return state === 'conflict' || state === null ? state : 'pending-upload';
  });
  readonly browserUploadRecovery = computed(() => {
    const state = this.browserRecoveryState();
    return state === 'conflict' ? null : state;
  });
  readonly canAbandonBrowserUpload = computed(() => this.browserUploadRecovery() === 'abandonable' && !this.historyStale());
  readonly activity = this.activityState.asReadonly();
  readonly operation = this.operationState.asReadonly();
  readonly connectionStatus = this.connectionStatusState.asReadonly();
  readonly networkEligible = this.networkEligibleState.asReadonly();
  readonly unconsumedRestoreOperationIds = this.restoreOperationIdsState.asReadonly();
  readonly activeOperation = computed<DropboxOperationState | null>(() => {
    if (this.platform === 'android') return this.nativeProgressState();
    const id = this.browserOperationId();
    const type = this.operation();
    if (!id || !type) return null;
    const transfer = this.transferProgress();
    return { platform: 'browser', id, type, status: 'RUNNING', stage: transfer?.stage ?? type,
      bytes: transfer?.bytes ?? null, total: transfer?.total ?? null, active: true,
      canCancel: ['backup', 'preview', 'restore', 'password', 'connect', 'refresh'].includes(type),
      background: false, minimized: false };
  });
  readonly busy = computed(() => {
    const operation = this.activeOperation();
    return !!this.operation() || !!operation?.active ||
      (operation?.status === 'WAITING_FOR_NETWORK' && operation.canCancel);
  });
  readonly datasetBusy = computed(() => this.datasetGate.busy(this.config.adapter));
  readonly localSettingsAvailable = computed(() => this.hostAccess() && !this.operation() && !this.activeOperation()?.active);
  readonly nativeOperationSubmitted = this.nativeSubmittedState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly lastVerified = this.verifiedState.asReadonly();
  readonly lastUploaded = this.uploadedState.asReadonly();
  readonly lastAttempted = this.attemptedState.asReadonly();
  readonly lastRestored = this.restoredState.asReadonly();
  readonly restoreReview = this.reviewState.asReadonly();
  readonly restoreFile = this.reviewFileState.asReadonly();
  readonly schedule = this.scheduleState.asReadonly();
  readonly pendingChanges = this.pendingState.asReadonly();
  readonly passwordStatus = this.passwordState.asReadonly();
  readonly transferProgress = this.progressState.asReadonly();
  readonly uploadStatus = this.uploadStatusState.asReadonly();
  readonly androidControls = this.nativeControls.asReadonly();
  private readonly hostAccessState = signal(inject(INITIAL_BACKUP_HOST_ACCESS, { optional: true }) ?? true);
  readonly hostAccess = this.hostAccessState.asReadonly();
  private readonly browserCredential = signal<{ accountId: string; password: string } | undefined>(undefined);
  readonly hasSessionPassword = computed(() => !!this.account() && this.browserCredential()?.accountId === this.account()?.id);
  private reviewedConnection?: string;
  private active?: AbortController;
  private sessionAbort = new AbortController();
  private nativeDispatched = false;
  private browser?: Promise<DropboxTransport>;
  private native?: Promise<NativeDropboxSession>;
  private listeners: PluginListenerHandle[] = [];
  private destroyed = false;
  private nativeRefresh?: { error?: DropboxSyncError };
  private nativeGeneration = 0;
  private nativeOperationEvents = 0;
  private nativeRestore?: { ticket: string; accountId: string };
  private reviewOwner?: AbortSignal;
  #reviewed?: ReviewedRestore;
  private keepReview?: { file?: BackupEntry; accountId: string; listing: string; revision: string };
  private lastUpload?: { fingerprint?: string; id: string; revision: string; listing: string };
  private abandonableUpload?: UploadJournal;
  private foregroundTimer?: number;
  private foregroundTick?: () => void;
  private lastForegroundAttempt?: string;

  readonly platform = this.overrideTransport ? 'mock' : !this.document.defaultView ? 'server'
    : Capacitor.getPlatform();
  readonly capabilities = {
    hostRestore: this.platform === 'web' || this.platform === 'mock',
    browserPassword: this.platform === 'web' || this.platform === 'mock',
    backgroundScheduling: this.platform === 'android' && Capacitor.isPluginAvailable('NgArDropboxSync'),
    foregroundScheduling: this.platform === 'web' || this.platform === 'mock',
    destructiveRecovery: false,
  } as const;

  constructor() {
    if (this.hostAccess() && this.config.initialSchedule && this.capabilities.foregroundScheduling
        && this.config.initialSchedule.network === 'connected') {
      this.setForegroundSchedule(this.config.initialSchedule);
    }
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.setHostAccess(false);
      this.stopForegroundTimer();
      for (const listener of this.listeners) void listener.remove().catch(() => undefined);
    });
  }

  /** A host lock cancels active work and drops browser credentials and review tickets. */
  setHostAccess(allowed: boolean): void {
    const previouslyAllowed = this.hostAccess();
    this.hostAccessState.set(allowed);
    if (allowed && !previouslyAllowed && !this.foregroundTick && this.config.initialSchedule &&
        this.capabilities.foregroundScheduling && this.schedule().network === 'connected') {
      this.setForegroundSchedule(this.schedule());
    }
    if (!allowed) {
      this.nativeGeneration++;
      this.nativeRefresh = undefined;
      this.cancel();
      this.clearSession();
      this.errorState.set(null);
      if (!this.destroyed && this.foregroundTick) this.setForegroundSchedule(this.schedule());
      const browser = this.browser;
      this.browser = undefined;
      void browser?.then(transport => transport.clearLocalAuthorization?.()).catch(() => undefined);
      this.overrideTransport?.clearLocalAuthorization?.();
    }
  }

  private get maximumBytes(): number {
    const limit = this.config.maximumBytes ?? browserLimit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > browserLimit) {
      throw new DropboxSyncError('configuration');
    }
    return limit;
  }

  private get decodedLimit(): number {
    const limit = this.config.maxDecodedBackupBytes ?? browserLimit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > browserLimit) throw new DropboxSyncError('configuration');
    return limit;
  }

  private checkConfig(): void {
    if ('nativeOnly' in this.config && this.config.nativeOnly === true && this.platform !== 'android') {
      throw new DropboxSyncError('unsupported-platform');
    }
    if (this.config.enabled === false || !/^[A-Za-z0-9_-]+$/.test(this.config.namespace)
        || !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(this.config.directory)
        || !/^[A-Za-z0-9_-]+$/.test(this.config.prefix)
        || !/^[A-Za-z0-9]+$/.test(this.config.extension ?? 'ards')
        || ((this.platform === 'web' || this.platform === 'mock') &&
          ((this.config.retentionCount ?? 0) > 0 || this.config.retentionScope === 'managed-directory'))) {
      throw new DropboxSyncError('configuration');
    }
  }

  private transport(): Promise<DropboxTransport> {
    if (this.overrideTransport) return Promise.resolve(this.overrideTransport);
    const browser = this.document.defaultView;
    if (this.platform !== 'web' || !browser) throw new DropboxSyncError('unsupported-platform');
    return this.browser ??= this.createBrowserTransport(this.config, browser);
  }

  private async openJournal(accountId: string): Promise<BrowserJournal | undefined> {
    const view = this.document.defaultView;
    if (!view || (this.platform !== 'web' && !this.memoryJournal)) return undefined;
    return BrowserJournal.open(view, this.config, accountId, this.memoryJournal);
  }

  private android(): Promise<NativeDropboxSession> {
    if (!Capacitor.isPluginAvailable('NgArDropboxSync')) throw new DropboxSyncError('configuration');
    this.native ??= import('./native-transport').then(async ({ NativeDropboxSession }) => {
      const native = new NativeDropboxSession(this.config);
      await native.verifyRestorePolicy();
      const authorization = await native.onAuthorization((error, sessionId) => {
        if (this.destroyed || !this.hostAccess()) return;
        // A direct reconnect response can already have adopted the generation reported by the observer.
        if (!error && sessionId && this.account()?.id === sessionId) return;
        this.nativeGeneration++;
        if (this.operationState() === 'connect') {
          if (error) this.errorState.set(error.code);
          return;
        }
        if (this.account()) this.active?.abort();
        this.clearSession();
        this.nativeRefresh = { error };
        this.flushNativeRefresh();
      });
      const listeners = [authorization];
      try {
        listeners.push(await native.onProgress((sessionId, value) => {
          if (!this.destroyed && this.account()?.id === sessionId) this.progressState.set(value);
        }));
        listeners.push(await native.onState((sessionId, state) => {
          // Explicit connect reads the new session itself. Queued observer events can still carry the old session.
          if (this.destroyed || this.operationState() === 'connect') return;
          const accountId = this.account()?.id;
          if ((accountId === sessionId || (!accountId && (state.account?.id ?? null) === sessionId))
              && (!state.account || state.account.id === sessionId)) {
            this.applyNativeState(state, !accountId);
          }
        }));
        listeners.push(await native.onOperation(event => {
          if (!this.destroyed && this.hostAccess() && this.account()?.id === event.sessionId) {
            this.nativeOperationEvents++;
            this.nativeProgressState.set(event.operation);
            this.restoreOperationIdsState.set(event.restoreOperationIds);
          }
        }));
      } catch (error) {
        await Promise.allSettled(listeners.map(listener => listener.remove()));
        throw error;
      }
      if (this.destroyed) await Promise.allSettled(listeners.map(listener => listener.remove()));
      else this.listeners = listeners;
      return native;
    }).catch(error => {
      this.native = undefined;
      throw error;
    });
    return this.native.then(native => {
      this.assertNativeRestorePolicy(native);
      return native;
    });
  }

  private assertNativeRestorePolicy(native: NativeDropboxSession): void {
    if (native.requireEncryptedRestore !== (this.config.requireEncryptedRestore === true)) {
      throw new DropboxSyncError('configuration');
    }
  }

  private flushNativeRefresh(): void {
    const event = this.nativeRefresh;
    if (!event || this.active || this.destroyed) return;
    this.nativeRefresh = undefined;
    const generation = this.nativeGeneration;
    void this.refresh().catch(() => undefined).then(() => {
      if (!this.destroyed && event.error && generation === this.nativeGeneration) this.errorState.set(event.error.code);
    });
  }

  connect(): Promise<void> {
    return this.run('connect', async signal => {
      if (this.platform === 'android') {
        this.clearSession();
        await (await this.android()).connect(signal);
      }
      else await (await this.transport()).connect(signal);
      await this.readAccount(signal);
    });
  }

  refresh(): Promise<void> {
    return this.run('refresh', signal => this.readAccount(signal));
  }

  disconnect(owner?: AbortSignal): Promise<void> {
    return this.run('disconnect', async signal => {
      const session = this.session();
      try {
        if (this.platform === 'android') {
          const id = this.account()?.id;
          await (await this.android()).disconnect(id, signal, this.markNativeSubmitted);
        }
        else await (await this.transport()).disconnect(signal);
      } finally {
        if (session === this.session() && (!signal.aborted || this.nativeOperationSubmitted())) this.clearSession();
      }
    }, owner);
  }

  /** Cancel local work or detach its waiter. Use cancelOperation(id) to stop detached Android work. */
  cancel(): void {
    this.active?.abort();
  }

  async cancelOperation(id: string): Promise<boolean> {
    const operation = this.activeOperation();
    if (!operation?.canCancel || operation.id !== id) return false;
    if (operation.platform === 'browser') { this.cancel(); return true; }
    return this.controlNativeOperation('cancel', id);
  }

  minimizeOperation(id: string, minimized: boolean): Promise<boolean> {
    return this.controlNativeOperation('minimize', id, minimized);
  }

  private async controlNativeOperation(action: 'cancel' | 'minimize', id: string, minimized?: boolean): Promise<boolean> {
    if (this.platform !== 'android' || !this.hostAccess() || this.activeOperation()?.id !== id) return false;
    const account = this.requireAccount().id;
    const session = this.session();
    const native = await this.android();
    if (session !== this.session() || this.activeOperation()?.id !== id) return false;
    return native.operationAction(action, account, id, minimized);
  }

  async consumeNativeRestoreReport(id: string): Promise<NativeResults['restore'] | undefined> {
    if (this.platform !== 'android' || !this.hostAccess() || !this.unconsumedRestoreOperationIds().includes(id)) return;
    const account = this.requireAccount().id;
    const session = this.session();
    const native = await this.android();
    if (session !== this.session()) return;
    const report = await native.consumeRestore(account, id);
    if (session !== this.session()) return;
    this.restoreOperationIdsState.update(ids => ids.filter(operationId => operationId !== id));
    return report;
  }

  async androidNotifications(action: 'status' | 'request' | 'settings' = 'status') {
    if (this.platform !== 'android' || !this.hostAccess()) throw new DropboxSyncError('unsupported-platform');
    const session = this.session();
    const native = await this.android();
    if (!this.hostAccess() || session !== this.session()) throw new DropboxSyncError('cancelled');
    return native.notifications(action);
  }

  private readonly markNativeDispatched = () => { this.nativeDispatched = true; };

  private readonly markNativeSubmitted = () => {
    this.markNativeDispatched();
    this.nativeSubmittedState.set(true);
  };

  syncNow(password?: string, confirmation?: string, owner?: AbortSignal): Promise<void> {
    return this.upload(password, false, undefined, undefined, confirmation, owner);
  }

  createBackup(password?: string, confirmation?: string, owner?: AbortSignal): Promise<void> {
    return this.upload(password, true, undefined, undefined, confirmation, owner);
  }

  /** Request a native backup and retain its typed outcome for custom hosts. */
  runAndroidBackup(force = false, owner?: AbortSignal): Promise<NativeBackupOutcome> {
    return this.run('backup', async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      return this.dispatchAndroidBackup(force, this.requireAccount().id, signal);
    }, owner);
  }

  private dispatchAndroidBackup(force: boolean, accountId: string, signal: AbortSignal): Promise<NativeBackupOutcome> {
    const session = this.session();
    return this.withNativeState(accountId, signal, native =>
      native.backup(force, accountId, signal, this.markNativeSubmitted)).then(result => {
      if (result.uploaded && this.hostAccess() && session === this.session() && this.account()?.id === accountId) {
        this.uploadedState.set(result.uploaded);
      }
      return result;
    });
  }

  /** Explicitly create a separate backup after reviewing the current remote head. */
  keepLocal(reviewed: BackupEntry, password?: string, confirmation?: string, owner?: AbortSignal): Promise<void> {
    return this.upload(password, true, reviewed, undefined, confirmation, owner);
  }

  reviewKeepLocal(file: BackupEntry, owner?: AbortSignal): Promise<void> {
    return this.reviewSeparateBackup(file, owner);
  }

  /** Review a freshly verified empty listing after the previously known history disappeared. */
  reviewEmptyBackupHistory(owner?: AbortSignal): Promise<void> {
    return this.reviewSeparateBackup(undefined, owner);
  }

  /** Commit only an explicit, current empty-history review. */
  createBackupAfterEmptyReview(password?: string, confirmation?: string, owner?: AbortSignal): Promise<void> {
    return this.upload(password, true, 'empty', undefined, confirmation, owner);
  }

  private reviewSeparateBackup(file?: BackupEntry, owner?: AbortSignal): Promise<void> {
    return this.run('preview', async signal => {
      this.dismissRestore();
      const account = this.requireAccount();
      const remote = await this.transport();
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      let files: readonly BackupEntry[];
      if (!file) {
        if (!this.capabilities.browserPassword) throw new DropboxSyncError('unsupported-platform');
        const journal = await this.openJournal(account.id);
        if (!journal) throw new DropboxSyncError('conflict');
        files = await journal.lock(signal, async () => {
          const { files, problem } = await this.reconcileJournal(journal, remote, account.id, await this.list(remote, signal), signal);
          if (problem !== 'conflict' || files.length || this.browserUploadRecovery()) {
            throw new DropboxSyncError(problem ?? 'conflict');
          }
          return files;
        });
      } else files = await this.list(remote, signal);
      const head = files[0];
      if (file && (!head || head.id !== file.id || head.revision !== file.revision || head.contentHash !== file.contentHash)) {
        throw new DropboxSyncError('conflict');
      }
      const local = await this.config.adapter.snapshot(signal);
      signal.throwIfAborted();
      this.reviewOwner = owner;
      this.keepReview = { file: head, accountId: account.id, listing: this.listIdentity(files), revision: local.revision };
    }, owner);
  }

  /** Verify the existing head with the old password before creating a separate encrypted revision. */
  rotatePassword(old: string, next: string, confirmation: string, owner?: AbortSignal): Promise<void> {
    if (this.platform === 'android') {
      return this.run('password', async signal => {
        this.validateConfiguredPassword(next);
        const id = this.requireAccount().id;
        await this.withNativeState(id, signal, native =>
          native.password(id, signal, this.markNativeSubmitted, 'rotate', old, confirmation, next));
      }, owner);
    }
    return this.upload(old || undefined, true, undefined, { next, confirmation }, undefined, owner);
  }

  abandonBrowserUpload(consent: true, owner?: AbortSignal): Promise<void> {
    return this.run('abandonUpload', async signal => {
      if (consent !== true) throw new DropboxSyncError('unsupported-platform');
      const reviewed = this.canAbandonBrowserUpload() ? this.abandonableUpload : undefined;
      const account = this.requireAccount();
      const journal = await this.openJournal(account.id);
      if (!journal) throw new DropboxSyncError('unsupported-platform');
      await journal.lock(signal, async () => {
        const remote = await this.transport();
        await this.assertBrowserAccount(remote, account.id, signal);
        await this.reconcileJournal(journal, remote, account.id, await this.list(remote, signal), signal);
        const current = this.abandonableUpload;
        if (!reviewed || !current || current.listing !== reviewed.listing
            || current.receipt.path !== reviewed.receipt.path || current.receipt.contentHash !== reviewed.receipt.contentHash
            || current.receipt.size !== reviewed.receipt.size) {
          throw new DropboxSyncError('conflict');
        }
        await this.assertBrowserAccount(remote, account.id, signal);
        const confirmed = await this.list(remote, signal);
        if (this.listIdentity(confirmed) !== current.listing
            || confirmed.some(file => file.path.toLowerCase() === current.receipt.path)) {
          await this.reconcileJournal(journal, remote, account.id, confirmed, signal);
          throw new DropboxSyncError('conflict');
        }
        signal.throwIfAborted();
        journal.clear();
        this.abandonableUpload = undefined;
        this.browserRecoveryState.set(null);
      });
    }, owner);
  }

  setAndroidBackupPassword(action: 'create' | 'unlock', password: string, confirmation?: string, owner?: AbortSignal): Promise<void> {
    return this.run('password', async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      if (action === 'create') this.validateConfiguredPassword(password);
      const id = this.requireAccount().id;
      await this.withNativeState(id, signal, native =>
        native.password(id, signal, this.markNativeSubmitted, action, password, confirmation));
    }, owner);
  }

  private validateConfiguredPassword(value: string): void {
    if (this.config.passwordPolicy && passwordFailures(value, this.config.passwordPolicy).length) {
      throw new DropboxSyncError('password-policy');
    }
  }

  /** Prepare a new browser password in this service session for an empty backup directory. */
  setBrowserSessionPassword(password: string, confirmation: string, owner?: AbortSignal): Promise<void> {
    return this.run('password', async signal => {
      if (!this.capabilities.browserPassword) throw new DropboxSyncError('unsupported-platform');
      const account = this.requireAccount();
      if (!password || confirmation !== password || passwordFailures(password, this.config.passwordPolicy).length) {
        throw new DropboxSyncError('password-policy');
      }
      const remote = await this.transport();
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      const journal = await this.openJournal(account.id);
      const configure = async () => {
        const listed = await this.list(remote, signal);
        const { files, problem } = journal ? await this.reconcileJournal(journal, remote, account.id, listed, signal) : { files: listed };
        if (problem || files.length) throw new DropboxSyncError(problem ?? 'conflict');
        signal.throwIfAborted();
        this.browserCredential.set({ accountId: account.id, password });
      };
      if (journal) await journal.lock(signal, configure);
      else await configure();
    }, owner);
  }

  /** Evaluate the native creation policy without starting or cancelling a sync operation. */
  async validateAndroidBackupPassword(password: string, owner?: AbortSignal): Promise<NativeResults['validatePassword']> {
    if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
    const id = this.requireAccount().id;
    const signal = owner ? AbortSignal.any([owner, this.sessionAbort.signal]) : this.sessionAbort.signal;
    return (await this.android()).command('validatePassword', { password }, id, signal);
  }

  async observeAndroidBiometricReset(ticket: string, update: (status: NativeBiometricAvailability) => void,
    owner: AbortSignal): Promise<void> {
    if (this.platform !== 'android') return;
    const account = this.requireAccount();
    const signal = AbortSignal.any([owner, this.sessionAbort.signal]);
    const native = await this.android();
    if (signal.aborted) return;
    const observationId = crypto.randomUUID();
    let events = 0;
    const listener = await native.onBiometric(account.id, observationId, status => {
      if (signal.aborted) return;
      events++;
      update(status);
    });
    if (signal.aborted) { await listener.remove().catch(() => undefined); return; }
    const stop = () => {
      signal.removeEventListener('abort', stop);
      void listener.remove().catch(() => undefined);
      void native.command('stopBiometricResetAvailability', { ticket, observationId }, account.id).catch(() => undefined);
    };
    signal.addEventListener('abort', stop, { once: true });
    try {
      const observedEvents = events;
      const { status } = await native.command('biometricResetAvailability', { ticket, observationId }, account.id, signal);
      if (!signal.aborted && events === observedEvents) update(status);
    } catch (error) { if (!signal.aborted) stop(); throw error; }
  }

  async authenticateAndroidBiometricReset(ticket: string, requestId: string, title: string, cancel: string,
    owner: AbortSignal, onRetired?: (id: string) => void): Promise<string> {
    if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
    const account = this.requireAccount();
    const signal = AbortSignal.any([owner, this.sessionAbort.signal]);
    const native = await this.android();
    signal.throwIfAborted();
    let retired = false;
    let cleaned = false;
    const listener = onRetired && native.onBiometricRetirement(account.id, ticket, requestId, id => {
      if (signal.aborted || retired) return;
      retired = true;
      cleanup();
      onRetired(id);
    });
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      signal.removeEventListener('abort', release);
      if (listener) void listener.then(handle => handle.remove()).catch(() => undefined);
    };
    const release = () => {
      cleanup();
      void native.command('releaseResetBiometric', { requestId }, account.id).catch(() => undefined);
    };
    try {
      if (listener) await listener;
      signal.throwIfAborted();
      signal.addEventListener('abort', release, { once: true });
      const { id } = await native.command('authenticateReset', { ticket, requestId, title, cancel }, account.id, signal);
      signal.throwIfAborted();
      if (retired) throw new DropboxSyncError('cancelled');
      return id;
    } catch (error) { cleanup(); throw error; }
  }

  /** Call an upstream operation. Destructive commands require the exact opaque review and explicit consent. */
  androidAction<A extends keyof NativeRequests>(action: A, request: NativeRequests[A], owner?: AbortSignal): Promise<NativeResults[A]> {
    return this.run(action, async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      if (action === 'confirmReset' && 'password' in request && typeof request.password === 'string') {
        this.validateConfiguredPassword(request.password);
      }
      const account = this.requireAccount();
      if (action === 'validatePassword' || action === 'preview' || action === 'check'
          || action === 'autoOffer' || action === 'discoverOffer' || action === 'dismissOffer'
          || action === 'reviewReset' || action === 'preferences') {
        const native = await this.android();
        signal.throwIfAborted();
        const result = await native.command(action, request, account.id, signal);
        signal.throwIfAborted();
        return result;
      }
      return this.withNativeState(account.id, signal, native =>
        native.command(action, request, account.id, signal,
          action === 'unlockHead' ? this.markNativeDispatched : this.markNativeSubmitted));
    }, owner);
  }

  setAndroidSchedule(schedule: SyncSchedule, owner?: AbortSignal): Promise<void> {
    return this.run('schedule', async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      this.checkSchedule(schedule);
      const id = this.account()?.id;
      const session = this.session();
      if (id) await this.withNativeState(id, signal, native => native.schedule(schedule, id, signal, this.markNativeSubmitted));
      else await (await this.android()).schedule(schedule, id, signal, this.markNativeSubmitted);
      if (session === this.session()) this.scheduleState.set({ ...schedule });
    }, owner);
  }

  /** Schedule one foreground attempt per eligible local calendar day. The callback is memory-only. */
  setForegroundSchedule(schedule: SyncSchedule, password?: () => string | undefined): void {
    const view = this.document.defaultView;
    if (!view || !this.capabilities.foregroundScheduling || schedule.network !== 'connected') {
      throw new DropboxSyncError('unsupported-platform');
    }
    this.checkSchedule(schedule);
    this.stopForegroundTimer();
    const settings = { ...schedule };
    this.scheduleState.set(settings);
    if (settings.frequency === 'off' || settings.frequency === 'manual') return;
    const tick = () => {
      if (!this.hostAccess() || this.document.visibilityState !== 'visible' || !view.navigator.onLine
          || this.active || !this.account()) return;
      if (this.config.passwordProtection && !password && !this.hasSessionPassword()) return;
      const slot = foregroundSlot(settings, new Date());
      if (!slot || slot === this.lastForegroundAttempt) return;
      this.lastForegroundAttempt = slot;
      void Promise.resolve().then(() => this.syncNow(password?.())).catch(() => undefined);
    };
    this.foregroundTick = tick;
    this.document.addEventListener('visibilitychange', tick);
    this.foregroundTimer = view.setInterval(tick, 30_000);
  }

  private stopForegroundTimer(): void {
    if (this.foregroundTimer !== undefined) this.document.defaultView?.clearInterval(this.foregroundTimer);
    this.foregroundTimer = undefined;
    if (this.foregroundTick) this.document.removeEventListener('visibilitychange', this.foregroundTick);
    this.foregroundTick = undefined;
  }

  private checkSchedule(schedule: SyncSchedule): void {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time)
        || !Number.isInteger(schedule.weekday) || schedule.weekday < 1 || schedule.weekday > 7) {
      throw new DropboxSyncError('configuration');
    }
  }

  prepareAndroidSnapshot(format: string): Promise<void> {
    return this.run('prepare', async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      const session = this.session();
      const id = this.account()?.id;
      const snapshot = await this.config.adapter.snapshot(signal);
      signal.throwIfAborted();
      if (this.session() !== session) throw new DropboxSyncError('conflict');
      if (!snapshot.revision || !snapshot.fingerprint || !snapshot.bytes.size) throw new DropboxSyncError('invalid-backup');
      const limit = this.config.maxDecodedBackupBytes
        ?? ((this.config.compressionEnabled ?? true) ? browserLimit : this.config.maximumBytes ?? browserLimit);
      if (!Number.isSafeInteger(limit) || limit < 1) throw new DropboxSyncError('configuration');
      if (snapshot.bytes.size > Math.min(limit, browserLimit)) throw new DropboxSyncError('too-large');
      if (id) {
        await this.withNativeState(id, signal, native => native.prepare(snapshot, format, signal, this.markNativeSubmitted));
      } else {
        await (await this.android()).prepare(snapshot, format, signal, this.markNativeSubmitted);
      }
    });
  }

  private upload(password: string | undefined, force: boolean, reviewed?: BackupEntry | 'empty',
    rotation?: { next: string; confirmation: string }, confirmation?: string, owner?: AbortSignal): Promise<void> {
    return this.run('backup', async signal => {
      const account = this.requireAccount();
      if (this.platform === 'android') {
        if (reviewed || rotation) throw new DropboxSyncError('unsupported-platform');
        const result = await this.dispatchAndroidBackup(force, account.id, signal);
        if (result.decision === 'CONFLICT' || result.decision === 'RESTORE_AVAILABLE') throw new DropboxSyncError('conflict');
        return;
      }
      const journal = await this.openJournal(account.id);
      const saved = this.browserCredential();
      const current = saved?.accountId === account.id ? saved.password : undefined;
      const action = () => this.uploadBrowser(account, journal, password ?? current, force, signal, reviewed, rotation,
        confirmation ?? (password === undefined ? current : undefined), owner);
      if (journal) await journal.lock(signal, action);
      else await action();
    }, owner);
  }

  private async uploadBrowser(account: DropboxAccount, journal: BrowserJournal | undefined, password: string | undefined,
    force: boolean, signal: AbortSignal, reviewed?: BackupEntry | 'empty', rotation?: { next: string; confirmation: string },
    confirmation?: string, owner?: AbortSignal): Promise<void> {
      const adapter = this.config.adapter;
      this.attemptedState.set(new Date().toISOString());
      const remote = await this.transport();
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      this.activityState.set('preparing');
      const snapshot = await adapter.snapshot(signal);
      if (!snapshot.revision || !snapshot.fingerprint || !snapshot.bytes.size) throw new DropboxSyncError('invalid-backup');
      if (snapshot.bytes.size > this.decodedLimit) throw new DropboxSyncError('too-large');
      const listed = await this.list(remote, signal);
      const { files: listing, problem } = journal
        ? await this.reconcileJournal(journal, remote, account.id, listed, signal) : { files: listed };
      if (problem && (!reviewed || this.browserUploadRecovery())) throw new DropboxSyncError(problem);
      const latest = listing[0];
      const listingKey = this.listIdentity(listing);
      const previous = this.lastUpload;
      if (reviewed) {
        const ticket = this.keepReview;
        if (this.reviewOwner !== owner) throw new DropboxSyncError('conflict');
        this.keepReview = undefined;
        if (!ticket || ticket.accountId !== account.id || ticket.listing !== listingKey
            || (reviewed === 'empty' ? !!ticket.file || !!latest : ticket.file?.id !== reviewed.id
                || ticket.file.revision !== reviewed.revision || ticket.file.contentHash !== reviewed.contentHash)) {
          throw new DropboxSyncError('conflict');
        }
        if (ticket.revision !== snapshot.revision) throw new DropboxSyncError('local-changed');
      }
      if (!reviewed && latest && (latest.id !== previous?.id || latest.revision !== previous.revision
          || previous.listing !== listingKey)) {
        throw new DropboxSyncError('conflict');
      }
      if (latest && !force && previous?.fingerprint === snapshot.fingerprint) return;
      const previousBytes = latest ? await this.verifiedDownload(remote, latest, signal) : undefined;
      const protectedHead = previousBytes && await isProtectedBackup(previousBytes);
      // Receipt comparison is an upload check. It never supplies a restore review or host payload.
      const verifiedPlaintext = previousBytes
        ? await openBackup(previousBytes, this.maximumBytes, password, false, signal, this.decodedLimit) : undefined;
      if (!force && !reviewed && !rotation && verifiedPlaintext
          && (protectedHead || (!this.config.passwordProtection && !password))
          && await dropboxContentHash(verifiedPlaintext, signal) === await dropboxContentHash(snapshot.bytes, signal)) {
        return;
      }
      if (rotation && !protectedHead) throw new DropboxSyncError('invalid-backup');
      const next = rotation?.next ?? password;
      if ((this.config.passwordProtection || protectedHead || rotation) && !next) {
        throw new DropboxSyncError('password-required');
      }
      if (rotation?.next !== rotation?.confirmation || (!rotation && next && !protectedHead && confirmation !== next)
          || (next && (!protectedHead || rotation) && passwordFailures(next, this.config.passwordPolicy).length)) {
        throw new DropboxSyncError('password-policy');
      }
      const bytes = await encodeBackup(snapshot.bytes, this.maximumBytes, this.decodedLimit, next,
        this.config.compressionEnabled ?? true, signal, stage => this.activityState.set(stage));
      const hash = await dropboxContentHash(bytes, signal);
      const path = this.config.directory + '/' + this.config.prefix + '-' + Date.now()
        + '-' + crypto.randomUUID() + '.' + (this.config.extension ?? 'ards');
      if ((await adapter.snapshot(signal)).revision !== snapshot.revision) throw new DropboxSyncError('local-changed');
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      const confirmed = await this.list(remote, signal);
      if (listingKey !== this.listIdentity(confirmed)) throw new DropboxSyncError('conflict');
      signal.throwIfAborted();
      const pending = { pending: true, listing: listingKey, receipt: {
        path: path.toLowerCase(), size: bytes.size, contentHash: hash,
      } };
      journal?.save(pending);
      if (journal) this.invalidateBrowserBaseline('unverified');
      this.staleState.set(true);
      this.activityState.set('uploading');
      const receipt = await remote.create(path, bytes, signal);
      if (receipt.path.toLowerCase() !== path.toLowerCase() || receipt.size !== bytes.size || receipt.contentHash !== hash) {
        throw new DropboxSyncError('invalid-backup');
      }
      await this.verifiedDownload(remote, receipt, signal, true);
      const after = await this.list(remote, signal);
      await this.assertBrowserAccount(remote, account.id, signal);
      const uploaded = after.find(file => file.id === receipt.id && file.revision === receipt.revision
        && file.path.toLowerCase() === pending.receipt.path && file.contentHash === hash && file.size === bytes.size);
      signal.throwIfAborted();
      const nextListing = this.recordVerifiedUpload(journal, pending, after, uploaded);
      if (!uploaded || nextListing === undefined) throw new DropboxSyncError('conflict');
      this.browserRecoveryState.set(null);
      this.lastUpload = { fingerprint: snapshot.fingerprint, id: receipt.id, revision: receipt.revision, listing: nextListing };
      this.verifiedState.set(new Date().toISOString());
      this.uploadedState.set(uploaded);
      if (next) this.browserCredential.set({ accountId: account.id, password: next });
  }

  /** Claim the automatic offer once per connection, after discovery completes. */
  claimHeadReview(): BackupEntry | undefined {
    const account = this.account();
    if (!this.hostAccess() || !account || this.historyStale() || this.operation()
        || this.reviewedConnection === account.id || this.androidControls().resetPending
        || (!this.capabilities.hostRestore && !this.androidControls().restore)) return undefined;
    this.reviewedConnection = account.id;
    return this.history()[0];
  }

  releaseHeadReview(accountId: string): void {
    if (this.reviewedConnection === accountId) this.reviewedConnection = undefined;
  }

  dismissAndroidOffer(file: BackupEntry, kind: 'review' | 'unlock', accountId: string): void {
    const session = this.session();
    void this.native?.then(native => {
      if (this.session() !== session || this.account()?.id !== accountId) return;
      return native.command('dismissOffer', { fileId: file.id, revision: file.revision, contentHash: file.contentHash, kind }, accountId);
    }).catch(() => undefined);
  }

  previewRestore(file: BackupEntry, password?: string, current = false, owner?: AbortSignal): Promise<void> {
    return this.run('preview', async signal => {
      this.dismissRestore();
      const account = this.requireAccount();
      if (this.platform === 'android') {
        const generation = this.nativeGeneration;
        const native = await this.android();
        signal.throwIfAborted();
        const result = await native.command('preview',
          { fileId: file.id, revision: file.revision, contentHash: file.contentHash, password, current },
          account.id, signal, () => {
            this.assertNativeRestorePolicy(native);
            this.markNativeDispatched();
          });
        try {
          signal.throwIfAborted();
          this.assertNativeRestorePolicy(native);
          if (generation !== this.nativeGeneration || this.account()?.id !== account.id) {
            throw new DropboxSyncError('conflict');
          }
        } catch (error) {
          await native.command('dismiss', { ticket: result.ticket }, account.id).catch(() => undefined);
          throw error;
        }
        this.nativeRestore = { ticket: result.ticket, accountId: account.id };
        this.reviewOwner = owner;
        this.reviewState.set({ summary: result.summary, details: result.details,
          canMerge: result.canMerge, canReplace: result.canReplace });
        this.reviewFileState.set(result.file ?? file);
        return;
      }
      const session = this.session();
      const remote = await this.transport();
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      const listing = await this.list(remote, signal);
      const verified = listing.find(candidate => candidate.id === file.id
        && candidate.revision === file.revision && candidate.contentHash === file.contentHash);
      if (!verified || (current && listing[0] !== verified)) throw new DropboxSyncError('conflict');
      const stored = await this.verifiedDownload(remote, verified, signal);
      const saved = this.browserCredential();
      const requireEncrypted = this.config.requireEncryptedRestore === true;
      const bytes = await openBackup(stored, this.maximumBytes,
        password ?? (saved?.accountId === account.id ? saved.password : undefined),
        requireEncrypted, signal, this.decodedLimit);
      const assertCurrentPreview = () => {
        signal.throwIfAborted();
        if (this.session() !== session || this.account()?.id !== account.id) throw new DropboxSyncError('cancelled');
        this.assertRestorePolicy(requireEncrypted);
      };
      assertCurrentPreview();
      const snapshot = await this.config.adapter.snapshot(signal);
      assertCurrentPreview();
      this.activityState.set('previewing');
      const review = await this.config.adapter.preview(bytes, signal);
      assertCurrentPreview();
      const remember = current && password && await isProtectedBackup(stored);
      if (current) {
        const [head] = await this.list(remote, signal);
        if (!head || head.id !== verified.id || head.revision !== verified.revision || head.contentHash !== verified.contentHash) {
          throw new DropboxSyncError('conflict');
        }
      }
      assertCurrentPreview();
      this.#reviewed = { file: verified, bytes, accountId: account.id, revision: snapshot.revision, review,
        listing: this.listIdentity(listing), encryptedRestoreVerified: requireEncrypted };
      this.reviewOwner = owner;
      this.reviewState.set(review);
      this.reviewFileState.set(verified);
      if (remember && password) {
        this.browserCredential.set({ accountId: account.id, password });
      }
    }, owner);
  }

  restore(mode: 'replace' | 'merge', owner?: AbortSignal): Promise<void> {
    return this.run('restore', async signal => {
      if (this.platform === 'android') {
        const review = this.nativeRestore;
        if (!review || review.accountId !== this.requireAccount().id) throw new DropboxSyncError('conflict');
        await this.withNativeState(review.accountId, signal, native =>
          native.command('restore', { ticket: review.ticket, mode, consent: true }, review.accountId, signal, () => {
            this.assertNativeRestorePolicy(native);
            if (this.nativeRestore !== review) throw new DropboxSyncError('cancelled');
            this.markNativeSubmitted();
            this.nativeRestore = undefined;
            this.reviewState.set(null);
            this.reviewFileState.set(null);
          }));
        return;
      }
      const ticket = this.#reviewed;
      const session = this.session();
      if (!ticket || ticket.accountId !== this.requireAccount().id
          || (mode === 'merge' && !ticket.review.canMerge)
          || (mode === 'replace' && ticket.review.canReplace === false)) {
        this.dismissRestore();
        throw new DropboxSyncError('conflict');
      }
      try {
        this.assertRestorePolicy(ticket.encryptedRestoreVerified);
        const journal = this.document.defaultView?.navigator.locks ? await this.openJournal(ticket.accountId) : undefined;
        const apply = async () => {
          const remote = await this.transport();
          if ((await remote.account(signal))?.id !== ticket.accountId) throw new DropboxSyncError('disconnected');
          const listing = await this.list(remote, signal);
          if (this.listIdentity(listing) !== ticket.listing) throw new DropboxSyncError('conflict');
          const head = listing[0];
          // Historical and merged data remain local changes relative to the current verified head.
          if (head !== undefined && head.id !== ticket.file.id) await this.verifiedDownload(remote, head, signal);
          const existing = journal?.inspect();
          // Restore approval cannot settle or replace a separate interrupted upload's evidence.
          const pending = existing?.unreadable || existing?.entry?.pending;
          signal.throwIfAborted();
          if (this.#reviewed !== ticket || this.session() !== session || this.account()?.id !== ticket.accountId) {
            throw new DropboxSyncError('cancelled');
          }
          this.assertRestorePolicy(ticket.encryptedRestoreVerified);
          this.dismissRestore();
          this.activityState.set('restoring');
          await this.config.adapter.applyRestore(ticket.bytes, mode, ticket.revision, signal);
          // A resolved adapter call means the transaction committed, even if cancellation arrived meanwhile.
          const sameSession = this.hostAccess() && this.session() === session && this.account()?.id === ticket.accountId;
          if (sameSession) this.restoredState.set(new Date().toISOString());
          if (pending || !head) return;
          const baseline = { id: head.id, revision: head.revision, listing: ticket.listing };
          if (sameSession) {
            this.lastUpload = baseline;
            this.verifiedState.set(new Date().toISOString());
          }
          try {
            journal?.save({ pending: false, listing: baseline.listing,
              receipt: { path: head.path.toLowerCase(), size: head.size, contentHash: head.contentHash } });
            if (sameSession) this.browserRecoveryState.set(null);
          } catch {
            // The host transaction has already committed. Surface the journal failure without reporting a rollback.
            if (sameSession) this.errorState.set('configuration');
          }
        };
        if (journal) await journal.lock(signal, apply);
        else await apply();
      } finally {
        if (this.#reviewed === ticket) this.dismissRestore();
      }
    }, owner);
  }

  private assertRestorePolicy(encryptedRestoreVerified: boolean): void {
    if (this.config.requireEncryptedRestore === true && !encryptedRestoreVerified) {
      throw new DropboxSyncError('invalid-backup');
    }
  }

  dismissRestore(owner?: AbortSignal): void {
    if (owner && owner !== this.reviewOwner) return;
    this.reviewOwner = undefined;
    const native = this.nativeRestore;
    this.nativeRestore = undefined;
    if (native) void this.native?.then(session => session.command('dismiss', { ticket: native.ticket }, native.accountId))
      .catch(() => undefined);
    this.#reviewed = undefined;
    this.keepReview = undefined;
    this.reviewState.set(null);
    this.reviewFileState.set(null);
  }

  private async readAccount(signal: AbortSignal): Promise<void> {
    this.staleState.set(true);
    if (this.platform === 'android') {
      const native = await this.android();
      const connecting = this.operationState() === 'connect';
      // Authorization can finish while the explicit connect is reading the bridge state.
      // Finish that read against the latest generation before releasing the caller.
      let generation: number;
      let operations: number;
      let state: NativeState;
      do {
        generation = this.nativeGeneration;
        operations = this.nativeOperationEvents;
        signal.throwIfAborted();
        state = await native.state();
        signal.throwIfAborted();
      } while (connecting && generation !== this.nativeGeneration);
      if (generation !== this.nativeGeneration) return;
      this.applyNativeState(state, operations === this.nativeOperationEvents);
      return;
    }
    const remote = await this.transport();
    const account = await remote.account(signal);
    signal.throwIfAborted();
    if (account?.id !== this.accountState()?.id) this.clearSession();
    this.accountState.set(account);
    if (account) {
      const journal = this.document.defaultView?.navigator.locks ? await this.openJournal(account.id) : undefined;
      if (journal) {
        await journal.lock(signal, async () => {
          const files = await this.list(remote, signal);
          const { problem } = await this.reconcileJournal(journal, remote, account.id, files, signal);
          if (problem) this.errorState.set(problem);
        });
      } else await this.list(remote, signal);
    }
  }

  private async withNativeState<T>(id: string, signal: AbortSignal,
    operation: (native: NativeDropboxSession) => Promise<T>): Promise<T> {
    const session = this.session();
    const native = await this.android();
    try {
      signal.throwIfAborted();
      if (this.account()?.id !== id || this.session() !== session) throw new DropboxSyncError('conflict');
      return await operation(native);
    } finally {
      // Read in-process recovery state even after an interruption. Keep the original operation result.
      if (!this.destroyed && session === this.session() && this.account()?.id === id) {
        const operations = this.nativeOperationEvents;
        const state = await native.cachedState(id).catch(() => undefined);
        if (state && session === this.session() && this.account()?.id === id && (!state.account || state.account.id === id)) {
          this.applyNativeState(state, operations === this.nativeOperationEvents);
        }
      }
    }
  }

  private applyNativeState(state: NativeState, useOperationSnapshot = false): void {
    if (!this.hostAccess()) return;
    if (state.account?.id !== this.accountState()?.id) {
      if (this.accountState()) this.active?.abort();
      this.clearSession();
    }
    this.accountState.set(state.account);
    this.connectionStatusState.set(state.connectionStatus);
    this.networkEligibleState.set(state.networkEligible ?? true);
    if (useOperationSnapshot && state.operation !== undefined) {
      this.nativeProgressState.set(state.operation);
      this.restoreOperationIdsState.set(state.restoreOperationIds ?? []);
    }
    this.historyState.set(state.backups);
    this.staleState.set(state.historyStale ?? false);
    this.verifiedState.set(state.lastVerified);
    this.attemptedState.set(state.lastAttempted ?? null);
    this.restoredState.set(state.lastRestored ?? null);
    if (state.schedule) this.scheduleState.set(state.schedule);
    this.pendingState.set(state.pendingChanges ?? false);
    this.passwordState.set(state.passwordStatus ?? null);
    this.uploadStatusState.set(state.uploadStatus ?? null);
    this.nativeControls.set({ restore: !!state.restoreEnabled, reset: !!state.passwordResetEnabled,
      resetPending: !!state.passwordResetPending });
  }

  private async reconcileJournal(journal: BrowserJournal, remote: DropboxTransport, accountId: string,
    files: readonly BackupEntry[], signal: AbortSignal): Promise<BrowserReconciliation> {
    this.abandonableUpload = undefined;
    const { entry: saved, unreadable } = journal.inspect();
    if (unreadable) {
      this.invalidateBrowserBaseline('unreadable');
      return { files, problem: 'pending-upload' };
    }
    if (!saved) {
      this.browserRecoveryState.set(null);
      return { files };
    }
    if (saved.pending) return this.reconcilePendingUpload(journal, remote, accountId, saved, files, signal);
    const receipt = this.findBrowserReceipt(files, saved);
    if (!receipt || this.listIdentity(files) !== saved.listing) {
      this.invalidateBrowserBaseline('conflict');
      return { files, problem: 'conflict' };
    }
    await this.verifiedDownload(remote, receipt, signal);
    signal.throwIfAborted();
    this.acceptBrowserBaseline(files, receipt, saved.listing);
    return { files };
  }

  private async reconcilePendingUpload(journal: BrowserJournal, remote: DropboxTransport, accountId: string,
    saved: UploadJournal, files: readonly BackupEntry[], signal: AbortSignal): Promise<BrowserReconciliation> {
    const receipt = this.findBrowserReceipt(files, saved);
    if (!receipt) return this.unresolvedBrowserUpload(saved, files);

    this.invalidateBrowserBaseline('unverified');
    try {
      await this.verifiedDownload(remote, receipt, signal, true);
    } catch (error) {
      if (!signal.aborted && error instanceof DropboxSyncError && error.code === 'invalid-backup') {
        this.invalidateBrowserBaseline('different-file');
      }
      throw error;
    }
    const current = await this.list(remote, signal);
    await this.assertBrowserAccount(remote, accountId, signal);
    signal.throwIfAborted();
    const currentReceipt = this.findBrowserReceipt(current, saved);
    const pinned = currentReceipt?.id === receipt.id && currentReceipt.revision === receipt.revision ? currentReceipt : undefined;
    const listing = this.recordVerifiedUpload(journal, saved, current, pinned);
    if (!pinned || listing === undefined) return { files: current, problem: 'conflict' };
    this.acceptBrowserBaseline(current, pinned, listing);
    return { files: current };
  }

  private findBrowserReceipt(files: readonly BackupEntry[], saved: UploadJournal): BackupEntry | undefined {
    return files.find(file => file.path.toLowerCase() === saved.receipt.path
      && file.size === saved.receipt.size && file.contentHash === saved.receipt.contentHash);
  }

  private unresolvedBrowserUpload(saved: UploadJournal, files: readonly BackupEntry[]): BrowserReconciliation {
    const occupied = files.some(file => file.path.toLowerCase() === saved.receipt.path);
    const unchanged = this.listIdentity(files) === saved.listing;
    const canAbandon = unchanged && !occupied;
    this.abandonableUpload = canAbandon ? saved : undefined;
    this.invalidateBrowserBaseline(canAbandon ? 'abandonable' : occupied ? 'different-file' : 'missing');
    return { files, problem: unchanged ? 'pending-upload' : 'conflict' };
  }

  private recordVerifiedUpload(journal: BrowserJournal | undefined, pending: UploadJournal,
    files: readonly BackupEntry[], receipt: BackupEntry | undefined): string | undefined {
    const unchanged = !!receipt && this.listIdentity(files.filter(file => file !== receipt)) === pending.listing;
    // Keep the prior baseline when the surrounding history changed. The verified receipt settles
    // the upload outcome but cannot authorize that history now or on a later connection.
    const listing = unchanged ? this.listIdentity(files) : pending.listing;
    journal?.save({ ...pending, pending: false, listing });
    if (unchanged) return listing;
    this.invalidateBrowserBaseline('conflict');
    return undefined;
  }

  private invalidateBrowserBaseline(recovery: BrowserUploadRecovery | 'conflict'): void {
    this.lastUpload = undefined;
    this.verifiedState.set(null);
    this.browserRecoveryState.set(recovery);
  }

  private acceptBrowserBaseline(files: readonly BackupEntry[], receipt: BackupEntry, listing: string): void {
    this.browserRecoveryState.set(null);
    if (files[0] === receipt && this.lastUpload?.revision !== receipt.revision) {
      this.lastUpload = { id: receipt.id, revision: receipt.revision, listing };
    }
    this.verifiedState.set(new Date().toISOString());
  }

  private async assertBrowserAccount(remote: DropboxTransport, accountId: string, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    const account = await remote.account(signal);
    signal.throwIfAborted();
    if (!this.hostAccess() || account?.id !== accountId || this.account()?.id !== accountId) {
      throw new DropboxSyncError('disconnected');
    }
  }

  private async list(remote: DropboxTransport, signal: AbortSignal): Promise<readonly BackupEntry[]> {
    this.activityState.set('listing');
    this.staleState.set(true);
    const prefix = (this.config.directory + '/' + this.config.prefix + '-').toLowerCase();
    const fixed = (this.config.directory + '/' + this.config.prefix + '.' + (this.config.extension ?? 'ards')).toLowerCase();
    const extension = '.' + (this.config.extension ?? 'ards').toLowerCase();
    const history = (await remote.list(this.config.directory, signal)).filter(file => {
      const path = file.path.toLowerCase();
      return path === fixed || (path.startsWith(prefix) && path.endsWith(extension)
        && /^\d+-[a-f0-9-]{36}$/.test(path.slice(prefix.length, -extension.length)));
    }).sort((left, right) => Date.parse(right.modifiedAt) - Date.parse(left.modifiedAt)
      || right.path.localeCompare(left.path));
    signal.throwIfAborted();
    this.historyState.set(history);
    this.staleState.set(false);
    return history;
  }

  private listIdentity(files: readonly BackupEntry[]): string {
    return JSON.stringify(files.map(item => JSON.stringify(
      [item.id, item.revision, item.path, item.size, item.contentHash])).sort());
  }

  private async verifiedDownload(remote: DropboxTransport, entry: BackupEntry, signal: AbortSignal, uploaded = false): Promise<Blob> {
    this.activityState.set(uploaded ? 'verifying-upload' : 'downloading');
    const maximum = this.maximumBytes;
    if (entry.size > maximum) throw new DropboxSyncError('too-large');
    const blob = await remote.download(entry, maximum, signal);
    if (!uploaded) this.activityState.set('verifying');
    if (blob.size !== entry.size || await dropboxContentHash(blob, signal) !== entry.contentHash) {
      throw new DropboxSyncError('invalid-backup');
    }
    return blob;
  }

  private requireAccount(): DropboxAccount {
    const account = this.accountState();
    if (!account) throw new DropboxSyncError('disconnected');
    return account;
  }

  private clearSession(): void {
    this.sessionAbort.abort();
    this.sessionAbort = new AbortController();
    this.sessionState.update(version => version + 1);
    this.browserCredential.set(undefined);
    this.abandonableUpload = undefined;
    this.browserRecoveryState.set(null);
    this.reviewedConnection = undefined;
    this.accountState.set(null);
    this.historyState.set([]);
    this.staleState.set(true);
    this.verifiedState.set(null);
    this.uploadedState.set(null);
    this.attemptedState.set(null);
    this.restoredState.set(null);
    this.pendingState.set(false);
    this.passwordState.set(null);
    this.progressState.set(null);
    this.nativeProgressState.set(null);
    this.restoreOperationIdsState.set([]);
    this.connectionStatusState.set(undefined);
    this.networkEligibleState.set(true);
    this.uploadStatusState.set(null);
    this.nativeControls.set({ restore: false, reset: false, resetPending: false });
    this.lastUpload = undefined;
    this.dismissRestore();
  }

  private async run<T>(operation: string, action: (signal: AbortSignal) => Promise<T>, owner?: AbortSignal): Promise<T> {
    if (owner?.aborted) throw new DropboxSyncError('cancelled');
    if (!this.hostAccess()) throw new DropboxSyncError('disconnected');
    if (this.active) throw new DropboxSyncError('busy');
    if (this.busy() && operation !== 'refresh' &&
        !((operation === 'schedule' || operation === 'disconnect') && this.localSettingsAvailable())) {
      throw new DropboxSyncError('busy');
    }
    const controller = new AbortController();
    const generation = this.nativeGeneration;
    const signal = owner ? AbortSignal.any([owner, controller.signal]) : controller.signal;
    const usesDataset = ['backup', 'preview', 'restore', 'prepare', 'password', 'keepLocal', 'confirmReset', 'resumeReset'].includes(operation);
    const releaseDataset = usesDataset ? this.datasetGate.acquire(this.config.adapter) : undefined;
    this.active = controller;
    if (this.platform === 'web' || this.platform === 'mock') {
      this.browserOperationId.set(crypto.randomUUID());
    }
    this.operationState.set(operation);
    switch (operation) {
      case 'connect': this.activityState.set('connecting'); break;
      case 'refresh': this.activityState.set('checking-connection'); break;
      case 'password': case 'confirmReset': case 'resumeReset': this.activityState.set('password'); break;
      case 'backup': case 'prepare': case 'keepLocal': this.activityState.set('preparing'); break;
      case 'preview': case 'check': case 'reviewReset': this.activityState.set('listing'); break;
      case 'restore': this.activityState.set('restoring'); break;
      case 'unlockHead': this.activityState.set('validating'); break;
    }
    this.errorState.set(null);
    try {
      this.checkConfig();
      return await action(signal);
    } catch (failure) {
      const cancelled = signal.aborted && (!this.nativeDispatched
        || (failure instanceof DOMException && failure.name === 'AbortError'));
      const error = cancelled ? new DropboxSyncError('cancelled')
        : failure instanceof DropboxSyncError ? failure : new DropboxSyncError('provider');
      if (operation === 'refresh') this.staleState.set(true);
      if (error.code === 'disconnected') this.clearSession();
      if (this.hostAccess() && generation === this.nativeGeneration && !owner?.aborted) this.errorState.set(error.code);
      throw error;
    } finally {
      releaseDataset?.();
      this.active = undefined;
      this.browserOperationId.set(null);
      this.nativeDispatched = false;
      this.nativeSubmittedState.set(false);
      this.activityState.set(null);
      this.operationState.set(null);
      this.flushNativeRefresh();
    }
  }
}

/** Local calendar semantics also prevent a duplicate on the repeated hour during a DST change. */
export function foregroundSlot(schedule: SyncSchedule, date: Date): string | null {
  if (schedule.frequency !== 'daily' && schedule.frequency !== 'weekly') return null;
  if (schedule.frequency === 'weekly' && (date.getDay() || 7) !== schedule.weekday) return null;
  const [hour, minute] = schedule.time.split(':').map(Number);
  if (date.getHours() * 60 + date.getMinutes() < hour * 60 + minute) return null;
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');
}
