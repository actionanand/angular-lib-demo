import { InjectionToken, WritableSignal, signal } from '@angular/core';
import { BackupDataAdapter, DropboxSyncError } from './contracts';

export const INITIAL_BACKUP_HOST_ACCESS = new InjectionToken<boolean>('Initial backup host access');

/** Coordinates foreground operations using the same adapter instance in one Angular app. */
export class BackupDatasetGate {
  private readonly owners = new WeakMap<BackupDataAdapter, WritableSignal<symbol | null>>();

  private state(adapter: BackupDataAdapter): WritableSignal<symbol | null> {
    let owner = this.owners.get(adapter);
    if (!owner) {
      owner = signal<symbol | null>(null);
      this.owners.set(adapter, owner);
    }
    return owner;
  }

  busy(adapter: BackupDataAdapter): boolean {
    return this.state(adapter)() !== null;
  }

  acquire(adapter: BackupDataAdapter): () => void {
    const owner = this.state(adapter);
    if (owner()) throw new DropboxSyncError('busy');
    const token = Symbol();
    owner.set(token);
    return () => {
      if (owner() === token) owner.set(null);
    };
  }
}

export const BACKUP_DATASET_GATE = new InjectionToken<BackupDatasetGate>('Backup dataset gate', {
  factory: () => new BackupDatasetGate(),
});
