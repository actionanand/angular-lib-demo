import { DOCUMENT } from '@angular/common';
import { DestroyRef, InjectionToken, Provider, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import {
  BackupEntry, DropboxAccount, DropboxSyncConfig, DropboxSyncError, DropboxTransport, RestoreReview, SyncErrorCode,
  passwordFailures, SyncSchedule,
} from './contracts';
import { browserLimit, dropboxContentHash, isProtectedBackup, openBackup, sealBackup } from './protocol';
import type { NativeDropboxSession } from './native-transport';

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
}

export class DropboxSyncService {
  readonly config = inject(DROPBOX_SYNC_CONFIG);
  private readonly document = inject(DOCUMENT);
  private readonly overrideTransport = inject(TRANSPORT, { optional: true });
  private readonly accountState = signal<DropboxAccount | null>(null);
  private readonly historyState = signal<readonly BackupEntry[]>([]);
  private readonly operationState = signal<string | null>(null);
  private readonly errorState = signal<SyncErrorCode | null>(null);
  private readonly verifiedState = signal<string | null>(null);
  private readonly reviewState = signal<RestoreReview | null>(null);
  private readonly scheduleState = signal<SyncSchedule>(manualSchedule);
  readonly account = this.accountState.asReadonly();
  readonly history = this.historyState.asReadonly();
  readonly operation = this.operationState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly lastVerified = this.verifiedState.asReadonly();
  readonly restoreReview = this.reviewState.asReadonly();
  readonly schedule = this.scheduleState.asReadonly();
  private active?: AbortController;
  private browser?: Promise<DropboxTransport>;
  private native?: Promise<NativeDropboxSession>;
  private reviewed?: ReviewedRestore;
  private lastUpload?: { fingerprint?: string; id: string; revision: string };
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
      this.cancel();
      this.stopForegroundTimer();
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
        || !/^[A-Za-z0-9]+$/.test(this.config.extension ?? 'ards')) {
      throw new DropboxSyncError('configuration');
    }
  }

  private transport(): Promise<DropboxTransport> {
    if (this.overrideTransport) return Promise.resolve(this.overrideTransport);
    const browser = this.document.defaultView;
    if (this.platform !== 'web' || !browser) throw new DropboxSyncError('unsupported-platform');
    return this.browser ??= import('./browser-transport').then(({ BrowserDropboxTransport }) =>
      new BrowserDropboxTransport(this.config, browser));
  }

  private android(): Promise<NativeDropboxSession> {
    if (!Capacitor.isPluginAvailable('NgArDropboxSync')) throw new DropboxSyncError('configuration');
    return this.native ??= import('./native-transport').then(({ NativeDropboxSession }) =>
      new NativeDropboxSession(this.config.namespace));
  }

  connect(): Promise<void> {
    return this.run('connect', async signal => {
      if (this.platform === 'android') await (await this.android()).connect();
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

  syncNow(password?: string): Promise<void> {
    return this.upload(password, false);
  }

  createBackup(password?: string): Promise<void> {
    return this.upload(password, true);
  }

  /** Explicitly create a separate backup after reviewing the current remote head. */
  keepLocal(reviewed: BackupEntry, password?: string): Promise<void> {
    return this.upload(password, true, reviewed);
  }

  /** Verify the existing head with the old password before creating a separate encrypted revision. */
  rotatePassword(old: string, next: string, confirmation: string): Promise<void> {
    if (this.platform === 'android') {
      return this.run('password', async () => (await this.android()).password('rotate', old, confirmation, next));
    }
    return this.upload(old, true, undefined, { next, confirmation });
  }

  setAndroidBackupPassword(action: 'create' | 'unlock', password: string, confirmation?: string): Promise<void> {
    return this.run('password', async () => {
      if (this.platform !== 'android') throw new DropboxSyncError('unsupported-platform');
      await (await this.android()).password(action, password, confirmation);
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
      if (snapshot.bytes.size > this.maximumBytes) throw new DropboxSyncError('too-large');
      await (await this.android()).prepare(snapshot, format, signal);
    });
  }

  private upload(password: string | undefined, force: boolean, reviewed?: BackupEntry,
    rotation?: { next: string; confirmation: string }): Promise<void> {
    return this.run('backup', async signal => {
      const account = this.requireAccount();
      if (this.platform === 'android') {
        if (reviewed || rotation) throw new DropboxSyncError('unsupported-platform');
        await (await this.android()).backup(force);
        await this.readAccount(signal);
        return;
      }

      const adapter = this.config.adapter;
      const remote = await this.transport();
      const snapshot = await adapter.snapshot(signal);
      if (!snapshot.revision || !snapshot.fingerprint || !snapshot.bytes.size) throw new DropboxSyncError('invalid-backup');
      if (snapshot.bytes.size > this.maximumBytes) throw new DropboxSyncError('too-large');
      const listing = await this.list(remote, signal);
      const latest = listing[0];
      const previous = this.lastUpload;
      if (reviewed && (!latest || latest.id !== reviewed.id || latest.revision !== reviewed.revision
          || latest.contentHash !== reviewed.contentHash)) throw new DropboxSyncError('conflict');
      if (!reviewed && latest && (latest.id !== previous?.id || latest.revision !== previous.revision)) {
        throw new DropboxSyncError('conflict');
      }
      if (latest && !force && previous?.fingerprint === snapshot.fingerprint) return;
      const previousBytes = latest ? await this.verifiedDownload(remote, latest, signal) : undefined;
      const protectedHead = previousBytes && await isProtectedBackup(previousBytes);
      if (protectedHead && previousBytes) await openBackup(previousBytes, this.maximumBytes, password, true, signal);
      if (rotation && !protectedHead) throw new DropboxSyncError('invalid-backup');
      const next = rotation?.next ?? password;
      if ((this.config.passwordProtection || protectedHead || rotation) && !next) {
        throw new DropboxSyncError('password-required');
      }
      if (rotation?.next !== rotation?.confirmation
          || (next && (!protectedHead || rotation) && passwordFailures(next, this.config.passwordPolicy).length)) {
        throw new DropboxSyncError('password-policy');
      }
      const bytes = next ? await sealBackup(snapshot.bytes, next, this.maximumBytes) : snapshot.bytes;
      const hash = await dropboxContentHash(bytes, signal);
      const path = this.config.directory + '/' + this.config.prefix + '-' + Date.now()
        + '-' + crypto.randomUUID() + '.' + (this.config.extension ?? 'ards');
      if ((await adapter.snapshot(signal)).revision !== snapshot.revision) throw new DropboxSyncError('local-changed');
      const confirmed = await this.list(remote, signal);
      if (this.listIdentity(listing) !== this.listIdentity(confirmed)) throw new DropboxSyncError('conflict');
      signal.throwIfAborted();
      const receipt = await remote.create(path, bytes, signal);
      if (receipt.path.toLowerCase() !== path.toLowerCase() || receipt.size !== bytes.size || receipt.contentHash !== hash) {
        throw new DropboxSyncError('invalid-backup');
      }
      await this.verifiedDownload(remote, receipt, signal);
      signal.throwIfAborted();
      if (this.accountState()?.id !== account.id) throw new DropboxSyncError('disconnected');
      this.lastUpload = { fingerprint: snapshot.fingerprint, id: receipt.id, revision: receipt.revision };
      this.verifiedState.set(new Date().toISOString());
      await this.list(remote, signal);
    });
  }

  previewRestore(file: BackupEntry, password?: string): Promise<void> {
    return this.run('preview', async signal => {
      this.dismissRestore();
      const account = this.requireAccount();
      const remote = await this.transport();
      const verified = (await this.list(remote, signal)).find(candidate => candidate.id === file.id
        && candidate.revision === file.revision);
      if (!verified) throw new DropboxSyncError('conflict');
      const current = await this.config.adapter.snapshot(signal);
      const stored = await this.verifiedDownload(remote, verified, signal);
      const bytes = await openBackup(stored, this.maximumBytes, password, !!this.config.passwordProtection, signal);
      const review = await this.config.adapter.preview(bytes, signal);
      signal.throwIfAborted();
      this.reviewed = { file: verified, bytes, accountId: account.id, revision: current.revision, review };
      this.reviewState.set(review);
    });
  }

  restore(mode: 'replace' | 'merge'): Promise<void> {
    return this.run('restore', async signal => {
      const ticket = this.reviewed;
      this.dismissRestore();
      if (!ticket || ticket.accountId !== this.requireAccount().id || (mode === 'merge' && !ticket.review.canMerge)) {
        throw new DropboxSyncError('conflict');
      }
      const listing = await this.list(await this.transport(), signal);
      if (!listing.some(item => item.id === ticket.file.id && item.revision === ticket.file.revision
          && item.contentHash === ticket.file.contentHash)) throw new DropboxSyncError('conflict');
      signal.throwIfAborted();
      await this.config.adapter.applyRestore(ticket.bytes, mode, ticket.revision, signal);
      if (mode === 'replace') this.lastUpload = { id: ticket.file.id, revision: ticket.file.revision };
    });
  }

  dismissRestore(): void {
    this.reviewed = undefined;
    this.reviewState.set(null);
  }

  private async readAccount(signal: AbortSignal): Promise<void> {
    if (this.platform === 'android') {
      const native = await this.android();
      const state = await native.state();
      signal.throwIfAborted();
      if (state.account?.id !== this.accountState()?.id) this.clearSession();
      this.accountState.set(state.account);
      this.historyState.set(state.backups);
      this.verifiedState.set(state.lastVerified);
      return;
    }
    const remote = await this.transport();
    const account = await remote.account(signal);
    signal.throwIfAborted();
    if (account?.id !== this.accountState()?.id) this.clearSession();
    this.accountState.set(account);
    if (account) await this.list(remote, signal);
  }

  private async list(remote: DropboxTransport, signal: AbortSignal): Promise<readonly BackupEntry[]> {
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
    return history;
  }

  private listIdentity(files: readonly BackupEntry[]): string {
    return JSON.stringify(files.map(item => [item.id, item.revision, item.path, item.contentHash]).sort());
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
    this.verifiedState.set(null);
    this.lastUpload = undefined;
    this.dismissRestore();
  }

  private async run(operation: string, action: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (this.active) throw new DropboxSyncError('busy');
    const controller = new AbortController();
    this.active = controller;
    this.operationState.set(operation);
    this.errorState.set(null);
    try {
      this.checkConfig();
      await action(controller.signal);
    } catch (failure) {
      const error = failure instanceof DropboxSyncError ? failure
        : new DropboxSyncError(controller.signal.aborted ? 'cancelled' : 'provider');
      if (error.code === 'disconnected') this.clearSession();
      this.errorState.set(error.code);
      throw error;
    } finally {
      this.active = undefined;
      this.operationState.set(null);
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
