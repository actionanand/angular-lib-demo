import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BackupDataAdapter } from '@ng-ar/backup-core';
import { DropboxSyncPanel, DropboxSyncService, MockDropboxTransport } from '@ng-ar/dropbox-sync';
import { ManualBackupService } from '@ng-ar/manual-backup';
import { expect, it, vi } from 'vitest';
import { BackupRestorePanel, BackupSuiteAccess, provideBackup } from './backup-restore-panel';
import { ManualBackupPanel } from './manual-backup-panel';

const adapter: BackupDataAdapter = {
  async snapshot() { return { bytes: new Blob(['sample']), revision: '1', fingerprint: 'sample' }; },
  async preview(data) { return { summary: await data.text() }; },
  async applyRestore() {},
};

it('starts a protected suite closed before either engine can access the dataset', async () => {
  const dataset = { ...adapter, snapshot: vi.fn(adapter.snapshot) };
  const transport = new MockDropboxTransport();
  const connect = vi.spyOn(transport, 'connect');
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Locked notes', adapter: dataset,
    namespace: 'locked-notes', initialHostAccess: false, dropbox: { directory: '/notes' },
  }, transport) });
  const manual = TestBed.inject(ManualBackupService);
  const cloud = TestBed.inject(DropboxSyncService);
  expect(manual.hostAccess()).toBe(false);
  expect(cloud.hostAccess()).toBe(false);
  await expect(manual.prepare()).rejects.toMatchObject({ code: 'permission' });
  await expect(cloud.connect()).rejects.toMatchObject({ code: 'disconnected' });
  expect(dataset.snapshot).not.toHaveBeenCalled();
  expect(connect).not.toHaveBeenCalled();
  const access = TestBed.inject(BackupSuiteAccess);
  access.setHostAccess(true);
  await cloud.connect();
  expect(manual.hostAccess()).toBe(true);
  access.setHostAccess(false);
  access.setHostAccess(true);
  expect(cloud.account()).toBeNull();
  expect(manual.accessGeneration()).toBe(1);
});

function pendingResult<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}

function openBrowserPicker(fixture: ComponentFixture<ManualBackupPanel>) {
  fixture.componentInstance.pick();
  const input: HTMLInputElement | null = fixture.nativeElement.querySelector('input[type=file]');
  if (!input) throw new Error('Expected an owned browser picker');
  return input;
}

function selectBrowserFile(input: HTMLInputElement, file: File) {
  const selection = new DataTransfer();
  selection.items.add(file);
  input.files = selection.files;
  input.dispatchEvent(new Event('change'));
}

it('ignores a retired picker even during a newer selection, and reselects the same file after cancellation', async () => {
  const dataset = { ...adapter, preview: vi.fn(adapter.preview) };
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Notes', adapter: dataset }) });
  const access = TestBed.inject(BackupSuiteAccess);
  const fixture = TestBed.createComponent(ManualBackupPanel);
  await fixture.whenStable();
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  try {
    const retired = openBrowserPicker(fixture);
    const file = new File(['archive'], 'notes.ards');
    access.setHostAccess(false);
    access.setHostAccess(true);
    // Check ownership even before the component effect can remove the stale input.
    selectBrowserFile(retired, file);
    await fixture.whenStable();
    expect(dataset.preview).not.toHaveBeenCalled();
    const cancelled = openBrowserPicker(fixture);
    cancelled.dispatchEvent(new Event('cancel'));
    expect(cancelled.isConnected).toBe(false);
    const active = openBrowserPicker(fixture);
    selectBrowserFile(cancelled, file);
    expect(dataset.preview).not.toHaveBeenCalled();
    selectBrowserFile(active, file);
    await vi.waitFor(() => expect(fixture.componentInstance.mode()).toBe('review'));
    expect(dataset.preview).toHaveBeenCalledTimes(1);
    await fixture.whenStable();
    fixture.componentInstance.close();
    selectBrowserFile(openBrowserPicker(fixture), file);
    await vi.waitFor(() => expect(dataset.preview).toHaveBeenCalledTimes(2));
  } finally { click.mockRestore(); }
});

it('cannot turn a late picker result into a restore ticket after route destruction', async () => {
  const dataset = { ...adapter, preview: vi.fn(adapter.preview) };
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Notes', adapter: dataset }) });
  const fixture = TestBed.createComponent(ManualBackupPanel);
  await fixture.whenStable();
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  try {
    const input = openBrowserPicker(fixture);
    fixture.destroy();
    selectBrowserFile(input, new File(['archive'], 'notes.ards'));
    expect(dataset.preview).not.toHaveBeenCalled();
    expect(TestBed.inject(ManualBackupService).review()).toBeNull();
  } finally { click.mockRestore(); }
});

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

it('inherits configuration and revokes both engines through the same boundary', async () => {
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Notes', adapter,
    namespace: 'shared-notes', prefix: 'Shared', extension: 'bknotes', dropbox: { directory: '/notes' },
  }, new MockDropboxTransport()) });
  const manual = TestBed.inject(ManualBackupService);
  const cloud = TestBed.inject(DropboxSyncService);
  const access = TestBed.inject(BackupSuiteAccess);
  expect(cloud.config).toMatchObject({ namespace: 'shared-notes', prefix: 'Shared', extension: 'bknotes' });
  await cloud.connect();
  await manual.setPassword('Three green fixture meadows!', 'Three green fixture meadows!');
  const prepared = await manual.prepare();
  const review = await manual.preview(new File(['archive'], 'archive.bknotes'));
  access.setHostAccess(false);
  expect(cloud.hostAccess()).toBe(false);
  expect(manual.hostAccess()).toBe(false);
  expect(cloud.account()).toBeNull();
  access.setHostAccess(true);
  expect(await manual.refreshPasswordState()).toBe('not-configured');
  await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'conflict' });
  await expect(manual.restore(review.id, 'replace', true)).rejects.toMatchObject({ code: 'conflict' });
});

it('excludes concurrent dataset work in both directions with real engines', async () => {
  const dataset = { ...adapter, snapshot: vi.fn(adapter.snapshot) };
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Notes', adapter: dataset, namespace: 'busy-notes',
    manual: { passwordProtection: false }, dropbox: { directory: '/notes', passwordProtection: false },
  }, new MockDropboxTransport()) });
  const manual = TestBed.inject(ManualBackupService);
  const cloud = TestBed.inject(DropboxSyncService);
  await cloud.connect();
  const pending = pendingResult<Awaited<ReturnType<typeof adapter.snapshot>>>();
  dataset.snapshot.mockReturnValueOnce(pending.promise);
  const preparation = manual.prepare();
  expect(cloud.datasetBusy()).toBe(true);
  await expect(cloud.createBackup()).rejects.toMatchObject({ code: 'busy' });
  pending.resolve(await adapter.snapshot(new AbortController().signal));
  await preparation;
  const upload = cloud.createBackup();
  expect(manual.datasetBusy()).toBe(true);
  await expect(manual.preview(new File(['backup'], 'notes.ards'))).rejects.toMatchObject({ code: 'busy' });
  await upload;
  expect(manual.datasetBusy()).toBe(false);
});

it('cancels route-owned preparation and leaves the service available on reopening', async () => {
  const dataset = { ...adapter, snapshot: vi.fn(adapter.snapshot) };
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Notes', adapter: dataset,
    manual: { passwordProtection: false },
  }) });
  const fixture = TestBed.createComponent(ManualBackupPanel);
  await fixture.whenStable();
  const pending = pendingResult<Awaited<ReturnType<typeof adapter.snapshot>>>();
  dataset.snapshot.mockReturnValueOnce(pending.promise);
  fixture.componentInstance.create();
  fixture.componentInstance.create();
  expect(dataset.snapshot).toHaveBeenCalledTimes(1);
  fixture.destroy();
  pending.resolve(await adapter.snapshot(new AbortController().signal));
  const manual = TestBed.inject(ManualBackupService);
  await vi.waitFor(() => expect(manual.operation()).toBeNull());
  expect(manual.prepared()).toBeNull();
  const next = TestBed.createComponent(ManualBackupPanel);
  await next.whenStable();
  next.componentInstance.create();
  await vi.waitFor(() => expect(next.componentInstance.mode()).toBe('destination'));
});

it('lets a committed-stage restore finish after the route is destroyed', async () => {
  const transaction = pendingResult<void>();
  const applyRestore = vi.fn(async () => { await transaction.promise; });
  const dataset = { ...adapter, applyRestore };
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Notes', adapter: dataset }) });
  const manual = TestBed.inject(ManualBackupService);
  const fixture = TestBed.createComponent(ManualBackupPanel);
  await fixture.whenStable();
  const review = await manual.preview(new File(['archive'], 'archive.ards'));
  fixture.componentInstance.restore(review.id, 'replace');
  await vi.waitFor(() => expect(applyRestore).toHaveBeenCalledTimes(1));
  expect(manual.operation()?.canCancel).toBe(false);
  fixture.destroy();
  transaction.resolve();
  await vi.waitFor(() => expect(manual.operation()).toBeNull());
  expect(manual.review()).toBeNull();
  const reopened = TestBed.createComponent(ManualBackupPanel);
  await reopened.whenStable();
  expect(reopened.componentInstance.mode()).toBeNull();
  expect(reopened.componentInstance.status()).toBe('restored');
  expect(manual.restoreResult()).toBeNull();
  const access = TestBed.inject(BackupSuiteAccess);
  access.setHostAccess(false);
  access.setHostAccess(true);
  await reopened.whenStable();
  expect(reopened.componentInstance.status()).toBeNull();
});

it('preserves the existing Dropbox panel and service identity in the combined provider', async () => {
  TestBed.configureTestingModule({ providers: provideBackup({ appName: 'Connected notes', adapter,
    theme: 'system', manual: { theme: 'dark' },
    dropbox: { namespace: 'combined', directory: '/combined', prefix: 'Notes', theme: 'light' },
  }, new MockDropboxTransport()) });
  const fixture = TestBed.createComponent(BackupRestorePanel);
  await fixture.whenStable();
  const manual = TestBed.inject(ManualBackupService);
  const dropbox = TestBed.inject(DropboxSyncService);
  expect(manual.config.adapter).toBe(dropbox.config.adapter);
  expect(fixture.componentInstance.cloud).toBe(dropbox);
  expect(fixture.componentInstance.effectiveTheme()).toBe('dark');
  expect(dropbox.config.theme).toBe('light');
  expect(DropboxSyncPanel).toBeDefined();
  expect(fixture.nativeElement.querySelector('ng-ar-dropbox-sync')).not.toBeNull();
});
