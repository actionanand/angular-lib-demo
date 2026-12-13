import { DOCUMENT } from '@angular/common';
import { DestroyRef, InjectionToken, Provider, computed, inject, signal } from '@angular/core';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import {
  BackupEntry, DropboxAccount, DropboxSyncConfig, DropboxSyncError, DropboxTransport, RestoreReview, SyncErrorCode,
  passwordFailures, SyncSchedule,
} from './contracts';
import { browserLimit, dropboxContentHash, isProtectedBackup, openBackup, sealBackup } from './protocol';
import type { NativeDropboxSession, NativeState } from './native-transport';
import { BrowserJournal } from './browser-journal';
import { BROWSER_TRANSPORT_FACTORY } from './browser-transport-provider';
import { NativeRequests, NativeResults, NativeUploadStatus, TransferProgress } from './native-contracts';

export const DROPBOX_SYNC_CONFIG = new InjectionToken<DropboxSyncConfig>('Dropbox sync configuration');
const TRANSPORT = new InjectionToken<DropboxTransport>('Dropbox sync transport');
const manualSchedule: SyncSchedule = { frequency: 'manual', time: '03:00', weekday: 7, network: 'connected' };

export function provideDropboxSync(config: DropboxSyncConfig | (() => DropboxSyncConfig),
  transport?: DropboxTransport | (() => DropboxTransport)): Provider[] {
  return [
    { provide: DROPBOX_SYNC_CONFIG, useFactory: typeof config === 'function' ? config : () => config },
    ...(transport ? [{ provide: TRANSPORT, useFactory: typeof transport === 'function' ? transport : () => transport }] : []),
    { provide: DropboxSyncService, useFactory: () => new DropboxSyncService() },
  ];
}

interface ReviewedRestore {
  readonly bytes: Blob;
  readonly file: BackupEntry;
  readonly accountId: string;
  readonly revision: string;
  readonly review: RestoreReview;
  readonly listing: string;
}

export class DropboxSyncService {
  readonly config = inject(DROPBOX_SYNC_CONFIG);
  private readonly document = inject(DOCUMENT);
  private readonly overrideTransport = inject(TRANSPORT, { optional: true });
  private readonly createBrowserTransport = inject(BROWSER_TRANSPORT_FACTORY);
  private readonly accountState = signal<DropboxAccount | null>(null);
  private readonly historyState = signal<readonly BackupEntry[]>([]);
  private readonly staleState = signal(true);
  private readonly operationState = signal<string | null>(null);
  private readonly errorState = signal<SyncErrorCode | null>(null);
  private readonly verifiedState = signal<string | null>(null);
  private readonly reviewState = signal<RestoreReview | null>(null);
  private readonly reviewFileState = signal<BackupEntry | null>(null);
  private readonly scheduleState = signal<SyncSchedule>(this.config.initialSchedule ?? manualSchedule);
  private readonly pendingState = signal(false);
  private readonly passwordState = signal<string | null>(null);
  private readonly progressState = signal<TransferProgress | null>(null);
  private readonly uploadStatusState = signal<NativeUploadStatus | null>(null);
  private readonly nativeControls = signal({ restore: false, reset: false, resetPending: false });
  readonly account = this.accountState.asReadonly();
  readonly history = computed(() => this.staleState() ? [] : this.historyState());
  readonly historyStale = this.staleState.asReadonly();
  readonly operation = this.operationState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly lastVerified = this.verifiedState.asReadonly();
  readonly restoreReview = this.reviewState.asReadonly();
  readonly restoreFile = this.reviewFileState.asReadonly();
  readonly schedule = this.scheduleState.asReadonly();
  readonly pendingChanges = this.pendingState.asReadonly();
  readonly passwordStatus = this.passwordState.asReadonly();
  readonly transferProgress = this.progressState.asReadonly();
  readonly uploadStatus = this.uploadStatusState.asReadonly();
  readonly androidControls = this.nativeControls.asReadonly();
  private active?: AbortController;
  private browser?: Promise<DropboxTransport>;
  private native?: Promise<NativeDropboxSession>;
  private listeners: PluginListenerHandle[] = [];
  private destroyed = false;
  private nativeRefresh?: { error?: DropboxSyncError };
  private nativeGeneration = 0;
  private nativeRestore?: { ticket: string; accountId: string };
  private reviewed?: ReviewedRestore;
  private keepReview?: { file: BackupEntry; accountId: string; listing: string; revision: string };
  private lastUpload?: { fingerprint?: string; id: string; revision: string; listing: string };
  private foregroundTimer?: number;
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
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.cancel();
      this.stopForegroundTimer();
      for (const listener of this.listeners) void listener.remove().catch(() => undefined);
    });
  }

  private get maximumBytes(): number {
    const limit = this.config.maximumBytes ?? browserLimit;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > browserLimit) {
      throw new DropboxSyncError('configuration');
    }
    return limit;
  }

  private checkConfig(): void {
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

  private android(): Promise<NativeDropboxSession> {
    if (!Capacitor.isPluginAvailable('NgArDropboxSync')) throw new DropboxSyncError('configuration');
    return this.native ??= import('./native-transport').then(async ({ NativeDropboxSession }) => {
      const native = new NativeDropboxSession(this.config);
      const authorization = await native.onAuthorization(error => {
        if (this.destroyed) return;
        this.nativeGeneration++;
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
          if (!this.destroyed && this.account()?.id === sessionId && (!state.account || state.account.id === sessionId)) {
            this.applyNativeState(state);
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
        await (await this.android()).connect();
      }
      else await (await this.transport()).connect(signal);
      await this.readAccount(signal);
    });
  }

  refresh(): Promise<void> {
    return this.run('refresh', signal => this.readAccount(signal));
  }

  disconnect(): Promise<void> {
    return this.run('disconnect', async signal => {
      try {
        if (this.platform === 'android') await (await this.android()).disconnect();
        else await (await this.transport()).disconnect(signal);
      } finally {
        this.clearSession();
      }
    });
  }

  cancel(): void {
    this.active?.abort();
    void this.native?.then(native => native.cancel()).catch(() => undefined);
  }

  syncNow(password?: string, confirmation?: string): Promise<void> {
    return this.upload(password, false, undefined, undefined, confirmation);
  }

  createBackup(password?: string, confirmation?: string): Promise<void> {
    return this.upload(password, true, undefined, undefined, confirmation);
  }

  /** Explicitly create a separate backup after reviewing the current remote head. */
  keepLocal(reviewed: BackupEntry, password?: string, confirmation?: string): Promise<void> {
    return this.upload(password, true, reviewed, undefined, confirmation);
  }

  reviewKeepLocal(file: BackupEntry): Promise<void> {
    return this.run('preview', async signal => {
      this.dismissRestore();
      const account = this.requireAccount();
      const files = await this.list(await this.transport(), signal);
      const head = files[0];
      if (!head || head.id !== file.id || head.revision !== file.revision || head.contentHash !== file.contentHash) {
        throw new DropboxSyncError('conflict');
      }
      const local = await this.config.adapter.snapshot(signal);
      signal.throwIfAborted();
      this.keepReview = { file: head, accountId: account.id, listing: this.listIdentity(files), revision: local.revision };
    });
  }

  /** Verify the existing head with the old password before creating a separate encrypted revision. */
  rotatePassword(old: string, next: string, confirmation: string): Promise<void> {
    if (this.platform === 'android') {
      return this.run('password', async signal => {
        const id = this.requireAccount().id;
        await this.withNativeState(id, signal, async native => native.password('rotate', old, confirmation, next));
      });
    }
    return this.upload(old, true, undefined, { next, confirmation });
  }

  abandonBrowserUpload(consent: true): Promise<void> {
    return this.run('abandonUpload', async signal => {
      const view = this.document.defaultView;
      if (consent !== true || this.platform !== 'web' || !view) throw new DropboxSyncError('unsupported-platform');
      const account = this.requireAccount();
      const journal = await BrowserJournal.open(view, this.config, account.id);
      await journal.lock(signal, async () => {
        const remote = await this.transport();
        if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
        const pending = journal.read();
        if (!pending?.pending) throw new DropboxSyncError('conflict');
        const listing = await this.list(remote, signal);
        if (this.listIdentity(listing) !== pending.listing
            || listing.some(file => file.path.toLowerCase() === pending.receipt.path)) {
          throw new DropboxSyncError('conflict');
        }
        journal.clear();
      });
    });
  }

  setAndroidBackupPassword(action: 'create' | 'unlock', password: string, confirmation?: string): Promise<void> {
    return this.run('password', async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      const id = this.requireAccount().id;
      await this.withNativeState(id, signal, async native => native.password(action, password, confirmation));
    });
  }

  /** Evaluate the native creation policy without starting or cancelling a sync operation. */
  async validateAndroidBackupPassword(password: string): Promise<NativeResults['validatePassword']> {
    if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
    const id = this.requireAccount().id;
    return (await this.android()).command('validatePassword', { password }, id);
  }

  /** Call an upstream operation. Destructive commands require the exact opaque review and explicit consent. */
  androidAction<A extends keyof NativeRequests>(action: A, request: NativeRequests[A]): Promise<NativeResults[A]> {
    return this.run(action, async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      const account = this.requireAccount();
      if (action === 'validatePassword' || action === 'preview' || action === 'check'
          || action === 'autoOffer' || action === 'reviewReset' || action === 'preferences') {
        const result = await (await this.android()).command(action, request, account.id);
        signal.throwIfAborted();
        return result;
      }
      return this.withNativeState(account.id, signal, native => native.command(action, request, account.id));
    });
  }

  setAndroidSchedule(schedule: SyncSchedule): Promise<void> {
    return this.run('schedule', async () => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      await (await this.android()).schedule(schedule);
      this.scheduleState.set({ ...schedule });
    });
  }

  /** Schedule one foreground attempt per eligible local calendar day. The callback is memory-only. */
  setForegroundSchedule(schedule: SyncSchedule, password?: () => string | undefined): void {
    const view = this.document.defaultView;
    if (!view || !this.capabilities.foregroundScheduling || schedule.network !== 'connected') {
      throw new DropboxSyncError('unsupported-platform');
    }
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time)
      || !Number.isInteger(schedule.weekday) || schedule.weekday < 1 || schedule.weekday > 7) {
      throw new DropboxSyncError('configuration');
    }
    this.stopForegroundTimer();
    const settings = { ...schedule };
    this.scheduleState.set(settings);
    if (settings.frequency === 'off' || settings.frequency === 'manual') return;
    const tick = () => {
      if (this.document.visibilityState !== 'visible' || !view.navigator.onLine || this.active || !this.account()) return;
      const slot = foregroundSlot(settings, new Date());
      if (!slot || slot === this.lastForegroundAttempt) return;
      this.lastForegroundAttempt = slot;
      void Promise.resolve().then(() => this.syncNow(password?.())).catch(() => undefined);
    };
    this.foregroundTimer = view.setInterval(tick, 30_000);
    tick();
  }

  private stopForegroundTimer(): void {
    if (this.foregroundTimer !== undefined) this.document.defaultView?.clearInterval(this.foregroundTimer);
    this.foregroundTimer = undefined;
  }

  prepareAndroidSnapshot(format: string): Promise<void> {
    return this.run('prepare', async signal => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      const snapshot = await this.config.adapter.snapshot(signal);
      if (!snapshot.revision || !snapshot.fingerprint || !snapshot.bytes.size) throw new DropboxSyncError('invalid-backup');
      const limit = this.config.maximumBytes ?? browserLimit;
      if (!Number.isSafeInteger(limit) || limit < 1) throw new DropboxSyncError('configuration');
      if (snapshot.bytes.size > Math.min(limit, browserLimit)) throw new DropboxSyncError('too-large');
      const id = this.account()?.id;
      if (id) {
        await this.withNativeState(id, signal, native => native.prepare(snapshot, format, signal));
      } else {
        await (await this.android()).prepare(snapshot, format, signal);
      }
    });
  }

  private upload(password: string | undefined, force: boolean, reviewed?: BackupEntry,
    rotation?: { next: string; confirmation: string }, confirmation?: string): Promise<void> {
    return this.run('backup', async signal => {
      const account = this.requireAccount();
      if (this.platform === 'android') {
        if (reviewed || rotation) throw new DropboxSyncError('unsupported-platform');
        await this.withNativeState(account.id, signal, native => native.backup(force));
        return;
      }
      const view = this.document.defaultView;
      const journal = this.platform === 'web' && view ? await BrowserJournal.open(view, this.config, account.id) : undefined;
      const action = () => this.uploadBrowser(account, journal, password, force, signal, reviewed, rotation, confirmation);
      if (journal) await journal.lock(signal, action);
      else await action();
    });
  }

  private async uploadBrowser(account: DropboxAccount, journal: BrowserJournal | undefined, password: string | undefined,
    force: boolean, signal: AbortSignal, reviewed?: BackupEntry, rotation?: { next: string; confirmation: string },
    confirmation?: string): Promise<void> {
      const adapter = this.config.adapter;
      const remote = await this.transport();
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      const snapshot = await adapter.snapshot(signal);
      if (!snapshot.revision || !snapshot.fingerprint || !snapshot.bytes.size) throw new DropboxSyncError('invalid-backup');
      if (snapshot.bytes.size > this.maximumBytes) throw new DropboxSyncError('too-large');
      const listing = await this.list(remote, signal);
      const latest = listing[0];
      const listingKey = this.listIdentity(listing);
      if (journal) {
        const error = await this.reconcileJournal(journal, remote, listing, signal);
        if (error && (!reviewed || journal.read()?.pending)) throw new DropboxSyncError(error);
      }
      const previous = this.lastUpload;
      if (reviewed) {
        const ticket = this.keepReview;
        this.keepReview = undefined;
        if (!ticket || ticket.accountId !== account.id || ticket.listing !== listingKey
            || ticket.file.id !== reviewed.id || ticket.file.revision !== reviewed.revision
            || ticket.file.contentHash !== reviewed.contentHash) throw new DropboxSyncError('conflict');
        if (ticket.revision !== snapshot.revision) throw new DropboxSyncError('local-changed');
      }
      if (!reviewed && latest && (latest.id !== previous?.id || latest.revision !== previous.revision
          || previous.listing !== listingKey)) {
        throw new DropboxSyncError('conflict');
      }
      if (latest && !force && previous?.fingerprint === snapshot.fingerprint) return;
      const previousBytes = latest ? await this.verifiedDownload(remote, latest, signal) : undefined;
      const protectedHead = previousBytes && await isProtectedBackup(previousBytes);
      const verifiedPlaintext = protectedHead && previousBytes
        ? await openBackup(previousBytes, this.maximumBytes, password, true, signal) : previousBytes;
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
      const bytes = next ? await sealBackup(snapshot.bytes, next, this.maximumBytes) : snapshot.bytes;
      const hash = await dropboxContentHash(bytes, signal);
      const path = this.config.directory + '/' + this.config.prefix + '-' + Date.now()
        + '-' + crypto.randomUUID() + '.' + (this.config.extension ?? 'ards');
      const confirmed = await this.list(remote, signal);
      if (listingKey !== this.listIdentity(confirmed)) throw new DropboxSyncError('conflict');
      if ((await adapter.snapshot(signal)).revision !== snapshot.revision) throw new DropboxSyncError('local-changed');
      signal.throwIfAborted();
      const pending = { pending: true, listing: listingKey, receipt: {
        path: path.toLowerCase(), size: bytes.size, contentHash: hash,
      } };
      journal?.save(pending);
      this.staleState.set(true);
      const receipt = await remote.create(path, bytes, signal);
      if (receipt.path.toLowerCase() !== path.toLowerCase() || receipt.size !== bytes.size || receipt.contentHash !== hash) {
        throw new DropboxSyncError('invalid-backup');
      }
      await this.verifiedDownload(remote, receipt, signal);
      signal.throwIfAborted();
      if (this.accountState()?.id !== account.id) throw new DropboxSyncError('disconnected');
      const after = await this.list(remote, signal);
      const uploaded = after.find(file => file.id === receipt.id && file.revision === receipt.revision
        && file.path.toLowerCase() === pending.receipt.path && file.contentHash === hash && file.size === bytes.size);
      if (!uploaded || this.listIdentity(after.filter(file => file !== uploaded)) !== listingKey) {
        throw new DropboxSyncError('conflict');
      }
      const nextListing = this.listIdentity(after);
      journal?.save({ ...pending, pending: false, listing: nextListing });
      this.lastUpload = { fingerprint: snapshot.fingerprint, id: receipt.id, revision: receipt.revision, listing: nextListing };
      this.verifiedState.set(new Date().toISOString());
  }

  previewRestore(file: BackupEntry, password?: string): Promise<void> {
    return this.run('preview', async signal => {
      this.dismissRestore();
      const account = this.requireAccount();
      if (this.platform === 'android') {
        const generation = this.nativeGeneration;
        const result = await (await this.android()).command('preview',
          { fileId: file.id, revision: file.revision, password }, account.id);
        signal.throwIfAborted();
        if (generation !== this.nativeGeneration) throw new DropboxSyncError('conflict');
        this.nativeRestore = { ticket: result.ticket, accountId: account.id };
        this.reviewState.set({ summary: result.summary, details: result.details,
          canMerge: result.canMerge, canReplace: result.canReplace });
        this.reviewFileState.set(result.file ?? file);
        return;
      }
      const remote = await this.transport();
      if ((await remote.account(signal))?.id !== account.id) throw new DropboxSyncError('disconnected');
      const listing = await this.list(remote, signal);
      const verified = listing.find(candidate => candidate.id === file.id
        && candidate.revision === file.revision);
      if (!verified) throw new DropboxSyncError('conflict');
      const current = await this.config.adapter.snapshot(signal);
      const stored = await this.verifiedDownload(remote, verified, signal);
      const bytes = await openBackup(stored, this.maximumBytes, password, !!this.config.passwordProtection, signal);
      const review = await this.config.adapter.preview(bytes, signal);
      signal.throwIfAborted();
      this.reviewed = { file: verified, bytes, accountId: account.id, revision: current.revision, review,
        listing: this.listIdentity(listing) };
      this.reviewState.set(review);
      this.reviewFileState.set(verified);
    });
  }

  restore(mode: 'replace' | 'merge'): Promise<void> {
    return this.run('restore', async signal => {
      if (this.platform === 'android') {
        const review = this.nativeRestore;
        this.nativeRestore = undefined;
        this.reviewState.set(null);
        this.reviewFileState.set(null);
        if (!review || review.accountId !== this.requireAccount().id) throw new DropboxSyncError('conflict');
        await this.withNativeState(review.accountId, signal, native =>
          native.command('restore', { ticket: review.ticket, mode, consent: true }, review.accountId));
        return;
      }
      const ticket = this.reviewed;
      this.dismissRestore();
      if (!ticket || ticket.accountId !== this.requireAccount().id
          || (mode === 'merge' && !ticket.review.canMerge)
          || (mode === 'replace' && ticket.review.canReplace === false)) {
        throw new DropboxSyncError('conflict');
      }
      const view = this.document.defaultView;
      const journal = this.platform === 'web' && view?.navigator.locks
        ? await BrowserJournal.open(view, this.config, ticket.accountId) : undefined;
      const apply = async () => {
        const remote = await this.transport();
        if ((await remote.account(signal))?.id !== ticket.accountId) throw new DropboxSyncError('disconnected');
        const listing = await this.list(remote, signal);
        if (this.listIdentity(listing) !== ticket.listing) throw new DropboxSyncError('conflict');
        const head = listing[0];
        // Historical and merged data remain local changes relative to the current verified head.
        if (head !== undefined && head.id !== ticket.file.id) await this.verifiedDownload(remote, head, signal);
        if (journal?.read()?.pending) await this.reconcileJournal(journal, remote, listing, signal);
        const pending = journal?.read()?.pending === true;
        signal.throwIfAborted();
        await this.config.adapter.applyRestore(ticket.bytes, mode, ticket.revision, signal);
        if (pending || !head) return;
        const baseline = { id: head.id, revision: head.revision, listing: ticket.listing };
        this.lastUpload = baseline;
        this.verifiedState.set(new Date().toISOString());
        try {
          journal?.save({ pending: false, listing: baseline.listing,
            receipt: { path: head.path.toLowerCase(), size: head.size, contentHash: head.contentHash } });
        } catch {
          // The host transaction has already committed. Surface the journal failure without reporting a rollback.
          this.errorState.set('configuration');
        }
      };
      if (journal) await journal.lock(signal, apply);
      else await apply();
    });
  }

  dismissRestore(): void {
    const native = this.nativeRestore;
    this.nativeRestore = undefined;
    if (native) void this.native?.then(session => session.command('dismiss', { ticket: native.ticket }, native.accountId))
      .catch(() => undefined);
    this.reviewed = undefined;
    this.keepReview = undefined;
    this.reviewState.set(null);
    this.reviewFileState.set(null);
  }

  private async readAccount(signal: AbortSignal): Promise<void> {
    this.staleState.set(true);
    if (this.platform === 'android') {
      const native = await this.android();
      const generation = this.nativeGeneration;
      const state = await native.state();
      signal.throwIfAborted();
      if (generation !== this.nativeGeneration) return;
      this.applyNativeState(state);
      return;
    }
    const remote = await this.transport();
    const account = await remote.account(signal);
    signal.throwIfAborted();
    if (account?.id !== this.accountState()?.id) this.clearSession();
    this.accountState.set(account);
    if (account) {
      const view = this.document.defaultView;
      if (view && this.platform === 'web' && view.navigator.locks) {
        const journal = await BrowserJournal.open(view, this.config, account.id);
        await journal.lock(signal, async () => {
          const files = await this.list(remote, signal);
          const problem = await this.reconcileJournal(journal, remote, files, signal);
          if (problem) this.errorState.set(problem);
        });
      } else await this.list(remote, signal);
    }
  }

  private async withNativeState<T>(id: string, signal: AbortSignal,
    operation: (native: NativeDropboxSession) => Promise<T>): Promise<T> {
    const native = await this.android();
    try {
      const result = await operation(native);
      signal.throwIfAborted();
      return result;
    } finally {
      // Read in-process recovery state even after an interruption. Keep the original operation result.
      if (!this.destroyed && this.account()?.id === id) {
        const state = await native.cachedState(id).catch(() => undefined);
        if (state && this.account()?.id === id && (!state.account || state.account.id === id)) {
          this.applyNativeState(state);
        }
      }
    }
  }

  private applyNativeState(state: NativeState): void {
    if (state.account?.id !== this.accountState()?.id) this.clearSession();
    this.accountState.set(state.account);
    this.historyState.set(state.backups);
    this.staleState.set(state.historyStale ?? false);
    this.verifiedState.set(state.lastVerified);
    if (state.schedule) this.scheduleState.set(state.schedule);
    this.pendingState.set(state.pendingChanges ?? false);
    this.passwordState.set(state.passwordStatus ?? null);
    this.uploadStatusState.set(state.uploadStatus ?? null);
    this.nativeControls.set({ restore: !!state.restoreEnabled, reset: !!state.passwordResetEnabled,
      resetPending: !!state.passwordResetPending });
  }

  private async reconcileJournal(journal: BrowserJournal, remote: DropboxTransport, files: readonly BackupEntry[],
    signal: AbortSignal): Promise<SyncErrorCode | undefined> {
    const saved = journal.read();
    if (!saved) return undefined;
    const listing = this.listIdentity(files);
    const receipt = files.find(file => file.path.toLowerCase() === saved.receipt.path
      && file.size === saved.receipt.size && file.contentHash === saved.receipt.contentHash);
    const expected = saved.pending && receipt ? this.listIdentity(files.filter(file => file !== receipt)) : listing;
    if (!receipt || expected !== saved.listing) {
      this.lastUpload = undefined;
      this.verifiedState.set(null);
      return saved.pending && !receipt && listing === saved.listing ? 'pending-upload' : 'conflict';
    }
    await this.verifiedDownload(remote, receipt, signal);
    if (saved.pending) journal.save({ ...saved, pending: false, listing });
    if (files[0] === receipt && this.lastUpload?.revision !== receipt.revision) {
      this.lastUpload = { id: receipt.id, revision: receipt.revision, listing };
    }
    this.verifiedState.set(new Date().toISOString());
    return undefined;
  }

  private async list(remote: DropboxTransport, signal: AbortSignal): Promise<readonly BackupEntry[]> {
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

  private async verifiedDownload(remote: DropboxTransport, entry: BackupEntry, signal: AbortSignal): Promise<Blob> {
    const maximum = this.maximumBytes;
    if (entry.size > maximum) throw new DropboxSyncError('too-large');
    const blob = await remote.download(entry, maximum, signal);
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
    this.accountState.set(null);
    this.historyState.set([]);
    this.staleState.set(true);
    this.verifiedState.set(null);
    this.pendingState.set(false);
    this.passwordState.set(null);
    this.progressState.set(null);
    this.uploadStatusState.set(null);
    this.nativeControls.set({ restore: false, reset: false, resetPending: false });
    this.lastUpload = undefined;
    this.dismissRestore();
  }

  private async run<T>(operation: string, action: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (this.active) throw new DropboxSyncError('busy');
    const controller = new AbortController();
    this.active = controller;
    this.operationState.set(operation);
    this.errorState.set(null);
    try {
      this.checkConfig();
      return await action(controller.signal);
    } catch (failure) {
      const error = controller.signal.aborted ? new DropboxSyncError('cancelled')
        : failure instanceof DropboxSyncError ? failure : new DropboxSyncError('provider');
      if (operation === 'refresh') this.staleState.set(true);
      if (error.code === 'disconnected') this.clearSession();
      this.errorState.set(error.code);
      throw error;
    } finally {
      this.active = undefined;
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
