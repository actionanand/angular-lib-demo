import { InjectionToken } from '@angular/core';
import { BackupDataAdapter, DropboxSyncError } from './contracts';

/** Coordinates foreground operations using the same adapter instance in one Angular app. */
export class BackupDatasetGate {
  private readonly owners = new WeakMap<BackupDataAdapter, symbol>();

  acquire(adapter: BackupDataAdapter): () => void {
    if (this.owners.has(adapter)) throw new DropboxSyncError('busy');
    const token = Symbol();
    this.owners.set(adapter, token);
    return () => {
      if (this.owners.get(adapter) === token) this.owners.delete(adapter);
    };
  }
}

export const BACKUP_DATASET_GATE = new InjectionToken<BackupDatasetGate>('Backup dataset gate', {
  factory: () => new BackupDatasetGate(),
});
