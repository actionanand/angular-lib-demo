import { BackupEntry, DropboxAccount, DropboxSyncError, DropboxTransport } from './contracts';
import { dropboxContentHash } from './protocol';

/** Isolated, in-memory Dropbox simulation with revision-pinned reads and create-only writes. */
export class MockDropboxTransport implements DropboxTransport {
  private connected = false;
  private readonly files = new Map<string, { file: BackupEntry; bytes: Blob }>();

  constructor(private readonly name = 'Demo account') {}

  async connect(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    this.connected = true;
  }

  async account(signal: AbortSignal): Promise<DropboxAccount | null> {
    signal.throwIfAborted();
    return this.connected ? { id: 'demo', name: this.name } : null;
  }

  async disconnect(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    this.connected = false;
  }

  async list(directory: string, signal: AbortSignal): Promise<readonly BackupEntry[]> {
    this.requireConnection(signal);
    return Array.from(this.files.values(), item => item.file)
      .filter(file => file.path.slice(0, file.path.lastIndexOf('/')) === directory);
  }

  async create(path: string, bytes: Blob, signal: AbortSignal): Promise<BackupEntry> {
    this.requireConnection(signal);
    const contentHash = await dropboxContentHash(bytes, signal);
    this.requireConnection(signal);
    if (this.files.has(path)) throw new DropboxSyncError('conflict');
    const file = Object.freeze({
      id: crypto.randomUUID(), revision: crypto.randomUUID(), path, size: bytes.size,
      contentHash, modifiedAt: new Date().toISOString(),
    });
    this.files.set(path, { file, bytes });
    return file;
  }

  async download(file: BackupEntry, maximumBytes: number, signal: AbortSignal): Promise<Blob> {
    this.requireConnection(signal);
    const item = this.files.get(file.path);
    if (!item || item.file.id !== file.id || item.file.revision !== file.revision) throw new DropboxSyncError('conflict');
    if (item.bytes.size > maximumBytes) throw new DropboxSyncError('too-large');
    return item.bytes;
  }

  private requireConnection(signal: AbortSignal): void {
    signal.throwIfAborted();
    if (!this.connected) throw new DropboxSyncError('disconnected');
  }
}
