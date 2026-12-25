import { TestBed } from '@angular/core/testing';
import { BackupDataAdapter } from '@ng-ar/backup-core';
import { DropboxSyncPanel, DropboxSyncService, MockDropboxTransport } from '@ng-ar/dropbox-sync';
import { ManualBackupService } from '@ng-ar/manual-backup';
import { expect, it } from 'vitest';
import { BackupRestorePanel, provideBackup } from './backup-restore-panel';

const adapter: BackupDataAdapter = {
  async snapshot() { return { bytes: new Blob(['sample']), revision: '1', fingerprint: 'sample' }; },
  async preview(data) { return { summary: await data.text() }; },
  async applyRestore() {},
};

it('mounts offline manual controls, applying partial options and the common namespace', () => {
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Offline notes', adapter,
    namespace: 'notes', manual: { compressionEnabled: false },
  }) });
  const fixture = TestBed.createComponent(BackupRestorePanel);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('ng-ar-manual-backup')).not.toBeNull();
  expect(fixture.nativeElement.querySelector('ng-ar-dropbox-sync')).toBeNull();
  expect(TestBed.inject(DropboxSyncService, null)).toBeNull();
  expect(TestBed.inject(ManualBackupService).config.namespace).toBe('notes');
  expect(TestBed.inject(ManualBackupService).compressionEnabled).toBe(false);
});

it('preserves the existing Dropbox panel and service identity in the combined provider', async () => {
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Connected notes', adapter,
    dropbox: { namespace: 'combined', directory: '/combined', prefix: 'Notes' },
  }, new MockDropboxTransport()) });
  const fixture = TestBed.createComponent(BackupRestorePanel);
  await fixture.whenStable();
  const manual = TestBed.inject(ManualBackupService);
  const dropbox = TestBed.inject(DropboxSyncService);
  expect(manual.config.adapter).toBe(dropbox.config.adapter);
  expect(fixture.componentInstance.cloud).toBe(dropbox);
  expect(DropboxSyncPanel).toBeDefined();
  expect(fixture.nativeElement.querySelector('ng-ar-dropbox-sync')).not.toBeNull();
});
