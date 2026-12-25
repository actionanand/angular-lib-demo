import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { DropboxSyncError, DropboxDataAdapter } from '@ng-ar/dropbox-sync/headless';
import { DropboxSyncService, provideDropboxSync } from '@ng-ar/dropbox-sync/headless';
import { MockDropboxTransport } from '@ng-ar/dropbox-sync/headless';
import { sealBackup } from '@ng-ar/backup-core';
import { DropboxSyncPanel } from './settings-panel';

const password = 'Amber!meadow7';

function gateUntilReleased() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function setup(encrypted = false) {
  const remote = new MockDropboxTransport();
  const abort = new AbortController();
  const plain = new Blob(['remote record']);
  const bytes = encrypted ? await sealBackup(plain, password, 8192) : plain;
  await remote.connect(abort.signal);
  const file = await remote.create('/test/Test.ards', bytes, abort.signal);
  const applyRestore = vi.fn<DropboxDataAdapter['applyRestore']>().mockResolvedValue(undefined);
  TestBed.configureTestingModule({ providers: provideDropboxSync({
    appName: 'Test', namespace: 'panel', directory: '/test', prefix: 'Test',
    adapter: {
      async snapshot() { return { bytes: new Blob(['local']), revision: '1', fingerprint: 'local' }; },
      async preview(value) { return { summary: await value.text(), canReplace: true, canMerge: true }; },
      applyRestore,
    },
  }, remote) });
  return { remote, file, applyRestore, sync: TestBed.inject(DropboxSyncService) };
}

function ui(fixture: ComponentFixture<DropboxSyncPanel>) {
  const host: HTMLElement = fixture.nativeElement;
  const dialog = host.querySelector('dialog')!;
  const click = (label: string, root: ParentNode = host) => {
    const button = [...root.querySelectorAll('button')].find(button =>
      (button.getAttribute('aria-label') ?? button.textContent?.trim()) === label);
    expect(button, label).toBeDefined();
    button!.click();
  };
  const enterPassword = (value: string) => {
    const field = dialog.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  return { dialog, click, enterPassword };
}

it('cancels a downloading comparison and permits a deliberate review after dismissal', async () => {
  const { remote, sync } = await setup();
  const gate = gateUntilReleased();
  const download = remote.download.bind(remote);
  const delayed = vi.spyOn(remote, 'download').mockImplementationOnce(async (entry, limit, signal) => {
    await gate.promise;
    return download(entry, limit, signal);
  });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  await vi.waitFor(() => expect(delayed).toHaveBeenCalled());
  const panel = ui(fixture);
  panel.click('Cancel');
  gate.resolve();
  await vi.waitFor(() => expect(sync.operation()).toBeNull());
  expect(panel.dialog.open).toBe(false);
  expect(sync.restoreReview()).toBeNull();
  await sync.refresh();
  await fixture.whenStable();
  expect(panel.dialog.open).toBe(false);
  panel.click('Review latest backup');
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  expect(panel.dialog.textContent).toContain('remote record');
});

it('cancels password verification on Escape and retries an interrupted offer after recreation', async () => {
  const { remote, sync } = await setup(true);
  const first = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(first);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  const originalDownload = remote.download.bind(remote);
  const gate = gateUntilReleased();
  const spy = vi.spyOn(remote, 'download').mockImplementationOnce(async (entry, limit, signal) => {
    await gate.promise;
    return originalDownload(entry, limit, signal);
  });
  panel.enterPassword(password);
  await first.whenStable();
  panel.click('Unlock backups', panel.dialog);
  await vi.waitFor(() => expect(spy).toHaveBeenCalled());
  panel.dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  gate.resolve();
  await vi.waitFor(() => expect(sync.operation()).toBeNull());
  expect(panel.dialog.open).toBe(false);
  expect(sync.hasSessionPassword()).toBe(false);
  expect(sync.restoreReview()).toBeNull();
  panel.click('Review latest backup');
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  first.destroy();
  const recreated = TestBed.createComponent(DropboxSyncPanel);
  await recreated.whenStable();
  await vi.waitFor(() => expect(ui(recreated).dialog.open).toBe(false));
  ui(recreated).click('Review latest backup');
  await vi.waitFor(() => expect(ui(recreated).dialog.open).toBe(true));
});

it('offers an automatic unlock again when an in-flight verification is destroyed', async () => {
  const { remote, sync } = await setup(true);
  const first = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(first);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  const originalDownload = remote.download.bind(remote);
  const gate = gateUntilReleased();
  const spy = vi.spyOn(remote, 'download').mockImplementationOnce(async (entry, limit, signal) => {
    await gate.promise;
    return originalDownload(entry, limit, signal);
  });
  panel.enterPassword(password);
  await first.whenStable();
  panel.click('Unlock backups', panel.dialog);
  await vi.waitFor(() => expect(spy).toHaveBeenCalled());
  first.destroy();
  const second = TestBed.createComponent(DropboxSyncPanel);
  gate.resolve();
  await vi.waitFor(() => expect(ui(second).dialog.open).toBe(true));
  expect(ui(second).dialog.textContent).toContain('Unlock backups');
  expect(sync.hasSessionPassword()).toBe(false);
});

it('shows a failed restore in its modal and requires a fresh review before retry', async () => {
  const { applyRestore } = await setup();
  applyRestore.mockRejectedValueOnce(new DropboxSyncError('local-changed'));
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(fixture);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  panel.click('Replace local data', panel.dialog);
  await vi.waitFor(() => expect(panel.dialog.querySelector('[role="alert"]')).not.toBeNull());
  expect(panel.dialog.querySelector('[role="alert"]')?.textContent).toContain('Local data changed');
  expect(applyRestore).toHaveBeenCalledTimes(1);
  panel.click('Review again', panel.dialog);
  await vi.waitFor(() => expect(panel.dialog.textContent).toContain('remote record'));
  await fixture.whenStable();
  panel.click('Replace local data', panel.dialog);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(false));
  expect(applyRestore).toHaveBeenCalledTimes(2);
});

it('shows an invalid schedule inside settings and keeps the previous schedule', async () => {
  const { sync } = await setup();
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(fixture);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  panel.click('Cancel', panel.dialog);
  panel.click('Settings');
  fixture.componentInstance.setDraftTime('');
  await fixture.whenStable();
  panel.click('Save settings', panel.dialog);
  await vi.waitFor(() => expect(panel.dialog.querySelector('[role="alert"]')).not.toBeNull());
  expect(sync.schedule().time).toBe('03:00');
});

it.each([false, true])('aborts a restore until the adapter commits (committed=%s)', async committed => {
  const { sync, applyRestore } = await setup();
  const ready = gateUntilReleased();
  const finish = gateUntilReleased();
  applyRestore.mockImplementationOnce(async (_bytes, _mode, _revision, signal) => {
    ready.resolve();
    await finish.promise;
    if (!committed) signal.throwIfAborted();
  });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(fixture);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  panel.click('Replace local data', panel.dialog);
  await ready.promise;
  panel.click('Cancel', panel.dialog);
  finish.resolve();
  await vi.waitFor(() => expect(sync.operation()).toBeNull());
  expect(panel.dialog.open).toBe(false);
  expect(sync.lastRestored() !== null).toBe(committed);
  expect(sync.error()).toBeNull();
});

it('does not retain an unlock when host authorization is revoked while downloading', async () => {
  const { sync, remote } = await setup(true);
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(fixture);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  const previous = remote.download.bind(remote);
  const gate = gateUntilReleased();
  const download = vi.spyOn(remote, 'download').mockImplementationOnce(async (entry, limit, signal) => {
    await gate.promise;
    return previous(entry, limit, signal);
  });
  panel.enterPassword(password);
  await fixture.whenStable();
  panel.click('Unlock backups', panel.dialog);
  await vi.waitFor(() => expect(download).toHaveBeenCalledOnce());
  sync.setHostAccess(false);
  gate.resolve();
  await vi.waitFor(() => expect(sync.operation()).toBeNull());
  expect(panel.dialog.open).toBe(false);
  expect(sync.hasSessionPassword()).toBe(false);
  expect(sync.restoreReview()).toBeNull();
});

it('rejects a latest backup password if the cloud head changes during verification', async () => {
  const { sync, remote } = await setup(true);
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = ui(fixture);
  await vi.waitFor(() => expect(panel.dialog.open).toBe(true));
  const previous = remote.download.bind(remote);
  const downloadStarted = gateUntilReleased();
  const finish = gateUntilReleased();
  vi.spyOn(remote, 'download').mockImplementationOnce(async (entry, limit, signal) => {
    downloadStarted.resolve();
    await finish.promise;
    return previous(entry, limit, signal);
  });
  panel.enterPassword(password);
  await fixture.whenStable();
  panel.click('Unlock backups', panel.dialog);
  await downloadStarted.promise;
  await remote.create(`/test/Test-${Date.now()}-${crypto.randomUUID()}.ards`, new Blob(['new head']), new AbortController().signal);
  finish.resolve();
  await vi.waitFor(() => expect(panel.dialog.querySelector('[role="alert"]')).not.toBeNull());
  expect(sync.hasSessionPassword()).toBe(false);
  expect(sync.restoreReview()).toBeNull();
  panel.click('Review again', panel.dialog);
  await vi.waitFor(() => expect(panel.dialog.textContent).toContain('new head'));
});
