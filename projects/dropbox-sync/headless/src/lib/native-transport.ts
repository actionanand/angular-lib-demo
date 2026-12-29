import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { BackupEntry, DropboxAccount, DropboxOperationState, DropboxSyncConfig, DropboxSyncError, SyncSchedule, SyncSnapshot } from './contracts';
import { dropboxContentHash } from './protocol';
import { NativeBackupOutcome, NativeBiometricAvailability, NativeBiometricRetirement, NativeRequests, NativeResults, NativeUploadStatus, TransferProgress } from './native-contracts';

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
  readonly connectionStatus?: 'VERIFIED' | 'UNVERIFIED' | 'DISCONNECTED' | 'AUTHORIZING' | 'REAUTHORIZATION_REQUIRED';
  readonly networkEligible?: boolean;
  readonly operation?: DropboxOperationState | null;
  readonly restoreOperationIds?: readonly string[];
}

export interface NativeNotificationStatus {
  readonly managed: boolean;
  readonly granted: boolean;
  readonly available: boolean;
  readonly canRequest: boolean;
  readonly title?: string | null;
  readonly description?: string | null;
}

interface NativeOperationEvent {
  namespace: string;
  sessionId: string;
  operation: DropboxOperationState | null;
  restoreOperationIds: readonly string[];
}

interface AndroidDropboxPlugin {
  addListener(event: 'authorization', listener: (event: {
    namespace: string; code?: string; sessionId?: string;
  }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'syncState', listener: (event: {
    namespace: string; sessionId: string | null; state: NativeState;
  }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'transferProgress', listener: (event: {
    namespace: string; sessionId: string; progress: TransferProgress | null;
  }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'operationState', listener: (event: NativeOperationEvent) => void): Promise<PluginListenerHandle>;
  addListener(event: 'dropboxBiometricAvailability', listener: (event: {
    namespace: string; sessionId: string; observationId: string; status: NativeBiometricAvailability;
  }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'dropboxBiometricProofRetired', listener: (event: NativeBiometricRetirement) => void): Promise<PluginListenerHandle>;
  command<A extends keyof NativeRequests>(options: NativeRequests[A] & {
    namespace: string; configuration: object; action: A; sessionId: string;
  }): Promise<NativeResults[A]>;
  operationAction(options: { namespace: string; sessionId: string; operationId: string;
    action: 'cancel' | 'minimize'; minimized?: boolean }): Promise<{ accepted: boolean }>;
  operationAction(options: { namespace: string; sessionId: string; operationId: string;
    action: 'consumeRestore' }): Promise<NativeResults['restore'] | undefined>;
  notifications(options: { namespace: string; action: 'status' | 'request' | 'settings' }): Promise<NativeNotificationStatus>;
  bridgePrivacy(): Promise<{ private: boolean }>;
  restorePolicy(options: { namespace: string; configuration: object }): Promise<{ requireEncryptedRestore: boolean }>;
  connect(options: { namespace: string }): Promise<void>;
  state(options: { namespace: string }): Promise<NativeState>;
  cachedState(options: { namespace: string; sessionId: string }): Promise<NativeState>;
  disconnect(options: { namespace: string; sessionId?: string }): Promise<void>;
  backup(options: { namespace: string; sessionId: string; force: boolean }): Promise<NativeBackupOutcome>;
  beginSnapshot(options: { namespace: string; revision: string; format: string; length: number;
    contentHash: string }): Promise<{ id: string }>;
  appendSnapshot(options: { namespace: string; id: string; offset: number; chunk: string }): Promise<void>;
  finishSnapshot(options: { namespace: string; id: string }): Promise<void>;
  discardSnapshot(options: { namespace: string; id: string }): Promise<void>;
  schedule(options: SyncSchedule & { namespace: string; sessionId?: string }): Promise<void>;
  password(options: { namespace: string; sessionId: string; action: 'create' | 'unlock' | 'rotate'; password: string;
    confirmation?: string; next?: string }): Promise<void>;
}

let plugin: AndroidDropboxPlugin | undefined;

export class NativeDropboxSession {
  private readonly options: { namespace: string; configuration: object };
  readonly requireEncryptedRestore: boolean;

  constructor(config: DropboxSyncConfig, private readonly bridge: AndroidDropboxPlugin =
    plugin ??= Capacitor.registerPlugin<AndroidDropboxPlugin>('NgArDropboxSync')) {
    this.requireEncryptedRestore = config.requireEncryptedRestore === true;
    this.options = { namespace: config.namespace, configuration: {
      appKey: config.appKey ?? '', enabled: config.enabled !== false, directory: config.directory,
      prefix: config.prefix, extension: config.extension ?? 'ards', maximumBytes: config.maximumBytes ?? null,
      passwordProtection: config.passwordProtection ?? false,
      requireEncryptedRestore: this.requireEncryptedRestore,
      compressionEnabled: config.compressionEnabled ?? true,
      maxDecodedBackupBytes: config.maxDecodedBackupBytes ?? null,
      retentionCount: config.retentionCount ?? null,
      retentionScope: config.retentionScope === 'managed-directory' ? 'MANAGED_DIRECTORY' : 'OWNED_ONLY',
    } };
  }

  async verifyRestorePolicy(): Promise<void> {
    if (!this.requireEncryptedRestore) return;
    const state = await this.call(() => this.bridge.restorePolicy(this.options));
    if (state?.requireEncryptedRestore !== true) throw new DropboxSyncError('configuration');
  }

  onAuthorization(listener: (error?: DropboxSyncError, sessionId?: string) => void): Promise<PluginListenerHandle> {
    return this.bridge.addListener('authorization', event => {
      if (event.namespace === this.options.namespace) listener(event.code ? this.translate(event.code) : undefined, event.sessionId);
    });
  }

  onProgress(listener: (sessionId: string, progress: TransferProgress | null) => void): Promise<PluginListenerHandle> {
    return this.bridge.addListener('transferProgress', event => {
      if (event.namespace === this.options.namespace) listener(event.sessionId, event.progress);
    });
  }

  onState(listener: (sessionId: string | null, state: NativeState) => void): Promise<PluginListenerHandle> {
    return this.bridge.addListener('syncState', event => {
      if (event.namespace === this.options.namespace) listener(event.sessionId, event.state);
    });
  }

  onOperation(listener: (event: NativeOperationEvent) => void): Promise<PluginListenerHandle> {
    return this.bridge.addListener('operationState', event => {
      if (event.namespace === this.options.namespace) listener(event);
    });
  }

  onBiometric(sessionId: string, observationId: string, listener: (status: NativeBiometricAvailability) => void): Promise<PluginListenerHandle> {
    return this.bridge.addListener('dropboxBiometricAvailability', event => {
      if (event.namespace === this.options.namespace && event.sessionId === sessionId && event.observationId === observationId) listener(event.status);
    });
  }

  onBiometricRetirement(sessionId: string, ticket: string, requestId: string,
    listener: (id: string) => void): Promise<PluginListenerHandle> {
    return this.bridge.addListener('dropboxBiometricProofRetired', event => {
      if (event.namespace === this.options.namespace && event.sessionId === sessionId &&
          event.ticket === ticket && event.requestId === requestId) listener(event.id);
    });
  }

  async operationAction(action: 'cancel' | 'minimize', sessionId: string, operationId: string,
    minimized?: boolean): Promise<boolean> {
    return (await this.call(() => this.bridge.operationAction({ ...this.options, action, sessionId, operationId, minimized }))).accepted;
  }

  consumeRestore(sessionId: string, operationId: string): Promise<NativeResults['restore'] | undefined> {
    return this.call(() => this.bridge.operationAction({ ...this.options, action: 'consumeRestore', sessionId, operationId }));
  }

  notifications(action: 'status' | 'request' | 'settings'): Promise<NativeNotificationStatus> {
    return this.call(() => this.bridge.notifications({ ...this.options, action }));
  }

  async command<A extends keyof NativeRequests>(action: A, request: NativeRequests[A], sessionId: string,
    signal?: AbortSignal, submitted?: () => void): Promise<NativeResults[A]> {
    signal?.throwIfAborted();
    if (action === 'validatePassword' || 'password' in request || action === 'confirmReset') {
      await this.requirePrivateBridge();
    }
    signal?.throwIfAborted();
    return this.dispatch(signal, submitted,
      () => this.bridge.command<A>({ ...request, ...this.options, action, sessionId }));
  }

  connect(signal: AbortSignal): Promise<void> {
    return this.dispatch(signal, undefined, () => this.bridge.connect(this.options));
  }

  state(): Promise<NativeState> {
    return this.call(() => this.bridge.state(this.options));
  }

  cachedState(sessionId: string): Promise<NativeState> {
    return this.call(() => this.bridge.cachedState({ ...this.options, sessionId }));
  }

  disconnect(sessionId: string | undefined, signal: AbortSignal, submitted: () => void): Promise<void> {
    return this.dispatch(signal, submitted, () => this.bridge.disconnect({ ...this.options, sessionId }));
  }

  backup(force: boolean, sessionId: string, signal: AbortSignal, submitted: () => void): Promise<NativeBackupOutcome> {
    return this.dispatch(signal, submitted, () => this.bridge.backup({ ...this.options, sessionId, force }));
  }

  schedule(schedule: SyncSchedule, sessionId: string | undefined, signal: AbortSignal, submitted: () => void): Promise<void> {
    return this.dispatch(signal, submitted, () => this.bridge.schedule({ ...schedule, ...this.options, sessionId }));
  }

  async password(sessionId: string, signal: AbortSignal, submitted: () => void, action: 'create' | 'unlock' | 'rotate',
    password: string, confirmation?: string, next?: string): Promise<void> {
    signal.throwIfAborted();
    await this.requirePrivateBridge();
    return this.dispatch(signal, submitted,
      () => this.bridge.password({ ...this.options, sessionId, action, password, confirmation, next }));
  }

  async prepare(snapshot: SyncSnapshot, format: string, signal: AbortSignal, submitted: () => void): Promise<void> {
    signal.throwIfAborted();
    await this.requirePrivateBridge();
    signal.throwIfAborted();
    const bytes = snapshot.bytes;
    const contentHash = await dropboxContentHash(bytes, signal);
    signal.throwIfAborted();
    const { id } = await this.call(() => this.bridge.beginSnapshot({
      ...this.options, revision: snapshot.revision, format, length: bytes.size, contentHash,
    }));
    try {
      const chunkSize = 48 * 1024;
      for (let offset = 0; offset < bytes.size; offset += chunkSize) {
        signal.throwIfAborted();
        const chunk = new Uint8Array(await bytes.slice(offset, offset + chunkSize).arrayBuffer());
        const encoded = btoa(String.fromCharCode(...chunk));
        await this.dispatch(signal, undefined, () => this.bridge.appendSnapshot({ ...this.options, id, offset, chunk: encoded }));
      }
      await this.dispatch(signal, submitted, () => this.bridge.finishSnapshot({ ...this.options, id }));
    } catch (error) {
      await this.bridge.discardSnapshot({ ...this.options, id }).catch(() => undefined);
      throw error;
    }
  }

  private async requirePrivateBridge(): Promise<void> {
    const state = await this.call(() => this.bridge.bridgePrivacy());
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
        case 'RATE_LIMITED': return new DropboxSyncError('rate-limited');
        default: return new DropboxSyncError('provider');
      }
  }
}
