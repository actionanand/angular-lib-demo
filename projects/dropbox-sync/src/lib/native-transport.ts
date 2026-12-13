import { registerPlugin } from '@capacitor/core';
import { BackupEntry, DropboxAccount, DropboxSyncError, SyncSchedule, SyncSnapshot } from './contracts';
import { dropboxContentHash } from './protocol';

interface NativeState {
  readonly account: DropboxAccount | null;
  readonly backups: readonly BackupEntry[];
  readonly lastVerified: string | null;
}

interface AndroidDropboxPlugin {
  bridgePrivacy(): Promise<{ private: boolean }>;
  connect(options: { namespace: string }): Promise<void>;
  state(options: { namespace: string }): Promise<NativeState>;
  disconnect(options: { namespace: string }): Promise<void>;
  backup(options: { namespace: string; force: boolean }): Promise<void>;
  cancel(options: { namespace: string }): Promise<void>;
  beginSnapshot(options: { namespace: string; revision: string; format: string; length: number;
    contentHash: string }): Promise<{ id: string }>;
  appendSnapshot(options: { namespace: string; id: string; offset: number; chunk: string }): Promise<void>;
  finishSnapshot(options: { namespace: string; id: string }): Promise<void>;
  discardSnapshot(options: { namespace: string; id: string }): Promise<void>;
  schedule(options: SyncSchedule & { namespace: string }): Promise<void>;
  password(options: { namespace: string; action: 'create' | 'unlock' | 'rotate'; password: string;
    confirmation?: string; next?: string }): Promise<void>;
}

const plugin = registerPlugin<AndroidDropboxPlugin>('NgArDropboxSync');

export class NativeDropboxSession {
  constructor(private readonly namespace: string) {}

  connect(): Promise<void> {
    return this.call(() => plugin.connect({ namespace: this.namespace }));
  }

  state(): Promise<NativeState> {
    return this.call(() => plugin.state({ namespace: this.namespace }));
  }

  disconnect(): Promise<void> {
    return this.call(() => plugin.disconnect({ namespace: this.namespace }));
  }

  backup(force: boolean): Promise<void> {
    return this.call(() => plugin.backup({ namespace: this.namespace, force }));
  }

  cancel(): Promise<void> {
    return this.call(() => plugin.cancel({ namespace: this.namespace }));
  }

  schedule(schedule: SyncSchedule): Promise<void> {
    return this.call(() => plugin.schedule({ ...schedule, namespace: this.namespace }));
  }

  async password(action: 'create' | 'unlock' | 'rotate', password: string,
    confirmation?: string, next?: string): Promise<void> {
    await this.requirePrivateBridge();
    return this.call(() => plugin.password({ namespace: this.namespace, action, password, confirmation, next }));
  }

  async prepare(snapshot: SyncSnapshot, format: string, signal: AbortSignal): Promise<void> {
    await this.requirePrivateBridge();
    const bytes = snapshot.bytes;
    const contentHash = await dropboxContentHash(bytes, signal);
    signal.throwIfAborted();
    const { id } = await this.call(() => plugin.beginSnapshot({
      namespace: this.namespace, revision: snapshot.revision, format, length: bytes.size, contentHash,
    }));
    try {
      const chunkSize = 48 * 1024;
      for (let offset = 0; offset < bytes.size; offset += chunkSize) {
        signal.throwIfAborted();
        const chunk = new Uint8Array(await bytes.slice(offset, offset + chunkSize).arrayBuffer());
        const encoded = btoa(String.fromCharCode(...chunk));
        await this.call(() => plugin.appendSnapshot({ namespace: this.namespace, id, offset, chunk: encoded }));
      }
      signal.throwIfAborted();
      await this.call(() => plugin.finishSnapshot({ namespace: this.namespace, id }));
    } catch (error) {
      await plugin.discardSnapshot({ namespace: this.namespace, id }).catch(() => undefined);
      throw error;
    }
  }

  private async requirePrivateBridge(): Promise<void> {
    const state = await this.call(() => plugin.bridgePrivacy());
    if (state.private !== true) throw new DropboxSyncError('configuration');
  }

  private async call<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      switch (code) {
        case 'SETUP_REQUIRED':
        case 'MISSING_APP_KEY':
        case 'CALLBACK_CONFIGURATION':
        case 'UNIMPLEMENTED': throw new DropboxSyncError('configuration');
        case 'DISCONNECTED':
        case 'AUTHORIZATION_REQUIRED': throw new DropboxSyncError('disconnected');
        case 'AUTHORIZATION_CANCELLED': throw new DropboxSyncError('authorization-cancelled');
        case 'REMOTE_CHANGED':
        case 'PENDING_UPLOAD': throw new DropboxSyncError('conflict');
        case 'PASSWORD_REQUIRED': throw new DropboxSyncError('password-required');
        case 'INCORRECT_PASSWORD_OR_TAMPERED': throw new DropboxSyncError('wrong-password');
        case 'PASSWORD_POLICY': throw new DropboxSyncError('password-policy');
        case 'INVALID_BACKUP': throw new DropboxSyncError('invalid-backup');
        case 'TOO_LARGE': throw new DropboxSyncError('too-large');
        case 'BUSY': throw new DropboxSyncError('busy');
        case 'LOCAL_CHANGED': throw new DropboxSyncError('local-changed');
        case 'NETWORK': throw new DropboxSyncError('network');
        default: throw new DropboxSyncError('provider');
      }
    }
  }
}
