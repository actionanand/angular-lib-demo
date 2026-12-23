import { PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { BackupEntry, DropboxAccount, DropboxSyncConfig, DropboxSyncError, SyncSchedule, SyncSnapshot } from './contracts';
import { dropboxContentHash } from './protocol';
import { NativeRequests, NativeResults, NativeUploadStatus, TransferProgress } from './native-contracts';

export interface NativeState {
  readonly account: DropboxAccount | null;
  readonly backups: readonly BackupEntry[];
  readonly lastVerified: string | null;
  readonly lastAttempted?: string | null;
  readonly lastRestored?: string | null;
  readonly historyStale?: boolean;
  readonly schedule?: SyncSchedule;
  readonly pendingChanges?: boolean;
  readonly passwordStatus?: string;
  readonly passwordResetPending?: boolean;
  readonly restoreEnabled?: boolean;
  readonly passwordResetEnabled?: boolean;
  readonly uploadStatus?: NativeUploadStatus | null;
}

interface AndroidDropboxPlugin {
  addListener(event: 'authorization', listener: (event: { namespace: string; code?: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'syncState', listener: (event: {
    namespace: string; sessionId: string; state: NativeState;
  }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'transferProgress', listener: (event: {
    namespace: string; sessionId: string; progress: TransferProgress | null;
  }) => void): Promise<PluginListenerHandle>;
  command<A extends keyof NativeRequests>(options: NativeRequests[A] & {
    namespace: string; configuration: object; action: A; sessionId: string; reviewId?: string;
  }): Promise<NativeResults[A]>;
  cancelReview(options: { namespace: string; sessionId: string; reviewId: string }): Promise<void>;
  bridgePrivacy(): Promise<{ private: boolean }>;
  connect(options: { namespace: string }): Promise<void>;
  state(options: { namespace: string }): Promise<NativeState>;
  cachedState(options: { namespace: string; sessionId: string }): Promise<NativeState>;
  disconnect(options: { namespace: string; sessionId?: string }): Promise<void>;
  backup(options: { namespace: string; sessionId: string; force: boolean }): Promise<void>;
  beginSnapshot(options: { namespace: string; revision: string; format: string; length: number;
    contentHash: string }): Promise<{ id: string }>;
  appendSnapshot(options: { namespace: string; id: string; offset: number; chunk: string }): Promise<void>;
  finishSnapshot(options: { namespace: string; id: string }): Promise<void>;
  discardSnapshot(options: { namespace: string; id: string }): Promise<void>;
  schedule(options: SyncSchedule & { namespace: string; sessionId?: string }): Promise<void>;
  password(options: { namespace: string; sessionId: string; action: 'create' | 'unlock' | 'rotate'; password: string;
    confirmation?: string; next?: string }): Promise<void>;
}

const plugin = registerPlugin<AndroidDropboxPlugin>('NgArDropboxSync');

export class NativeDropboxSession {
  private readonly options: { namespace: string; configuration: object };

  constructor(config: DropboxSyncConfig) {
    this.options = { namespace: config.namespace, configuration: {
      appKey: config.appKey ?? '', enabled: config.enabled !== false, directory: config.directory,
      prefix: config.prefix, extension: config.extension ?? 'ards', maximumBytes: config.maximumBytes ?? null,
      passwordProtection: config.passwordProtection ?? false,
      compressionEnabled: config.compressionEnabled ?? false,
      maxDecodedBackupBytes: config.maxDecodedBackupBytes ?? null,
      retentionCount: config.retentionCount ?? null,
      retentionScope: config.retentionScope === 'managed-directory' ? 'MANAGED_DIRECTORY' : 'OWNED_ONLY',
    } };
  }

  onAuthorization(listener: (error?: DropboxSyncError) => void): Promise<PluginListenerHandle> {
    return plugin.addListener('authorization', event => {
      if (event.namespace === this.options.namespace) listener(event.code ? this.translate(event.code) : undefined);
    });
  }

  onProgress(listener: (sessionId: string, progress: TransferProgress | null) => void): Promise<PluginListenerHandle> {
    return plugin.addListener('transferProgress', event => {
      if (event.namespace === this.options.namespace) listener(event.sessionId, event.progress);
    });
  }

  onState(listener: (sessionId: string, state: NativeState) => void): Promise<PluginListenerHandle> {
    return plugin.addListener('syncState', event => {
      if (event.namespace === this.options.namespace) listener(event.sessionId, event.state);
    });
  }

  async command<A extends keyof NativeRequests>(action: A, request: NativeRequests[A], sessionId: string,
    signal?: AbortSignal, submitted?: () => void): Promise<NativeResults[A]> {
    signal?.throwIfAborted();
    if (action === 'validatePassword' || 'password' in request || action === 'confirmReset') {
      await this.requirePrivateBridge();
    }
    signal?.throwIfAborted();
    const reviewId = signal && (action === 'preview' || action === 'unlockHead' || action === 'discoverOffer')
      ? crypto.randomUUID() : undefined;
    const cancel = () => {
      if (reviewId) void this.call(() => plugin.cancelReview({ namespace: this.options.namespace, sessionId, reviewId }))
        .catch(() => undefined);
    };
    if (reviewId) signal?.addEventListener('abort', cancel, { once: true });
    try {
      return await this.dispatch(signal, submitted,
        () => plugin.command<A>({ ...request, ...this.options, action, sessionId, reviewId }));
    } finally {
      if (reviewId) signal?.removeEventListener('abort', cancel);
    }
  }

  connect(signal: AbortSignal): Promise<void> {
    return this.dispatch(signal, undefined, () => plugin.connect(this.options));
  }

  state(): Promise<NativeState> {
    return this.call(() => plugin.state(this.options));
  }

  cachedState(sessionId: string): Promise<NativeState> {
    return this.call(() => plugin.cachedState({ ...this.options, sessionId }));
  }

  disconnect(sessionId: string | undefined, signal: AbortSignal, submitted: () => void): Promise<void> {
    return this.dispatch(signal, submitted, () => plugin.disconnect({ ...this.options, sessionId }));
  }

  backup(force: boolean, sessionId: string, signal: AbortSignal, submitted: () => void): Promise<void> {
    return this.dispatch(signal, submitted, () => plugin.backup({ ...this.options, sessionId, force }));
  }

  schedule(schedule: SyncSchedule, sessionId: string | undefined, signal: AbortSignal, submitted: () => void): Promise<void> {
    return this.dispatch(signal, submitted, () => plugin.schedule({ ...schedule, ...this.options, sessionId }));
  }

  async password(sessionId: string, signal: AbortSignal, submitted: () => void, action: 'create' | 'unlock' | 'rotate',
    password: string, confirmation?: string, next?: string): Promise<void> {
    signal.throwIfAborted();
    await this.requirePrivateBridge();
    return this.dispatch(signal, submitted,
      () => plugin.password({ ...this.options, sessionId, action, password, confirmation, next }));
  }

  async prepare(snapshot: SyncSnapshot, format: string, signal: AbortSignal, submitted: () => void): Promise<void> {
    signal.throwIfAborted();
    await this.requirePrivateBridge();
    signal.throwIfAborted();
    const bytes = snapshot.bytes;
    const contentHash = await dropboxContentHash(bytes, signal);
    signal.throwIfAborted();
    const { id } = await this.call(() => plugin.beginSnapshot({
      ...this.options, revision: snapshot.revision, format, length: bytes.size, contentHash,
    }));
    try {
      const chunkSize = 48 * 1024;
      for (let offset = 0; offset < bytes.size; offset += chunkSize) {
        signal.throwIfAborted();
        const chunk = new Uint8Array(await bytes.slice(offset, offset + chunkSize).arrayBuffer());
        const encoded = btoa(String.fromCharCode(...chunk));
        await this.dispatch(signal, undefined, () => plugin.appendSnapshot({ ...this.options, id, offset, chunk: encoded }));
      }
      await this.dispatch(signal, submitted, () => plugin.finishSnapshot({ ...this.options, id }));
    } catch (error) {
      await plugin.discardSnapshot({ ...this.options, id }).catch(() => undefined);
      throw error;
    }
  }

  private async requirePrivateBridge(): Promise<void> {
    const state = await this.call(() => plugin.bridgePrivacy());
    if (state.private !== true) throw new DropboxSyncError('configuration');
  }

  private dispatch<T>(signal: AbortSignal | undefined, submitted: (() => void) | undefined,
    operation: () => Promise<T>): Promise<T> {
    signal?.throwIfAborted();
    submitted?.();
    return this.call(operation);
  }

  private async call<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const rejected = error as { code?: unknown; data?: { retryAfterMillis?: unknown } } | null;
      const translated = this.translate(rejected?.code);
      const retry = rejected?.data?.retryAfterMillis;
      throw typeof retry === 'number' && Number.isFinite(retry)
        ? new DropboxSyncError(translated.code, retry) : translated;
    }
  }

  private translate(code: unknown): DropboxSyncError {
      switch (code) {
        case 'SETUP_REQUIRED':
        case 'MISSING_APP_KEY':
        case 'CALLBACK_CONFIGURATION':
        case 'UNIMPLEMENTED': return new DropboxSyncError('configuration');
        case 'PERMISSION': return new DropboxSyncError('permission');
        case 'DISCONNECTED':
        case 'AUTHORIZATION_REQUIRED': return new DropboxSyncError('disconnected');
        case 'AUTHORIZATION_CANCELLED': return new DropboxSyncError('authorization-cancelled');
        case 'REMOTE_CHANGED': return new DropboxSyncError('conflict');
        case 'PENDING_UPLOAD': return new DropboxSyncError('pending-upload');
        case 'INVALID_SELECTION':
        case 'SESSION_CHANGED': return new DropboxSyncError('conflict');
        case 'PASSWORD_REQUIRED': return new DropboxSyncError('password-required');
        case 'INCORRECT_PASSWORD_OR_TAMPERED': return new DropboxSyncError('wrong-password');
        case 'PASSWORD_POLICY': return new DropboxSyncError('password-policy');
        case 'INVALID_BACKUP': return new DropboxSyncError('invalid-backup');
        case 'TOO_LARGE': return new DropboxSyncError('too-large');
        case 'BUSY': return new DropboxSyncError('busy');
        case 'CANCELLED': return new DropboxSyncError('cancelled');
        case 'LOCAL_CHANGED': return new DropboxSyncError('local-changed');
        case 'NETWORK': return new DropboxSyncError('network');
        default: return new DropboxSyncError('provider');
      }
  }
}
