import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BackupEntry, DropboxDataAdapter, DropboxSyncError } from './contracts';
import { DropboxSyncService, foregroundSlot, provideDropboxSync, provideNativeDropboxSync } from './dropbox-sync.service';
import { MockDropboxTransport } from './mock-transport';
import { dropboxContentHash, encodeBackup } from './protocol';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}

function setup(remote = new MockDropboxTransport(), protectedBackups = false, memoryJournal = false,
  compression: () => boolean | undefined = () => undefined, strict = () => false) {
  let revision = 1;
  let value = 'first';
  const change = (text: string) => { value = text; revision++; };
  const adapter: DropboxDataAdapter = {
    async snapshot() { return { bytes: new Blob([value]), revision: String(revision), fingerprint: value }; },
    async preview(bytes) { return { summary: await bytes.text() }; },
    async applyRestore(bytes, mode, expected, signal) {
      const restored = await bytes.text();
      signal.throwIfAborted();
      if (expected !== String(revision)) throw new DropboxSyncError('local-changed');
      if (mode !== 'replace') throw new DropboxSyncError('configuration');
      change(restored);
    },
  };
  TestBed.configureTestingModule({ providers: provideDropboxSync({
    appName: 'Backup regression', namespace: 'test', directory: '/test', prefix: 'Test',
    adapter, passwordProtection: protectedBackups, get compressionEnabled() { return compression(); },
    get requireEncryptedRestore() { return strict(); },
  }, remote, { memoryJournal }) });
  return { service: TestBed.inject(DropboxSyncService), remote, adapter, change, value: () => value };
}

it('keeps an ambiguous upload across changed history and refuses both automatic and reviewed uploads', async () => {
  const { service, remote } = setup(new MockDropboxTransport(), false, true);
  await service.connect();
  const create = vi.spyOn(remote, 'create').mockRejectedValueOnce(new DropboxSyncError('network'));
  await expect(service.createBackup()).rejects.toMatchObject({ code: 'network' });
  const external = await remote.create('/test/Test.ards', new Blob(['independent']), new AbortController().signal);
  await service.refresh();
  expect(service.browserRecovery()).toBe('pending-upload');
  await service.reviewKeepLocal(external);
  await expect(service.keepLocal(external)).rejects.toMatchObject({ code: 'conflict' });
  expect(service.browserRecovery()).toBe('pending-upload');
  await expect(service.abandonBrowserUpload(true)).rejects.toMatchObject({ code: 'conflict' });
  expect(create).toHaveBeenCalledTimes(2);
});

it('does not accept an empty-history approval after the remote listing or local revision changes', async () => {
  const { service, remote, change } = setup(new MockDropboxTransport(), false, true);
  await service.connect();
  await service.createBackup();
  const original = service.history()[0];
  const list = remote.list.bind(remote);
  vi.spyOn(remote, 'list').mockImplementation(async (directory, signal) =>
    (await list(directory, signal)).filter(entry => entry.id !== original.id));
  await service.refresh();
  expect(service.browserRecovery()).toBe('conflict');
  await service.reviewEmptyBackupHistory();
  change('different local revision');
  await expect(service.createBackupAfterEmptyReview()).rejects.toMatchObject({ code: 'local-changed' });
  await service.reviewEmptyBackupHistory();
  await remote.create('/test/Test.ards', new Blob(['independent']), new AbortController().signal);
  await expect(service.createBackupAfterEmptyReview()).rejects.toMatchObject({ code: 'conflict' });
  expect(service.history()).toHaveLength(1);
});

it('rejects native-only configuration before initiating browser authorization', async () => {
  const open = vi.spyOn(window, 'open');
  try {
    TestBed.configureTestingModule({ providers: provideNativeDropboxSync({
      nativeOnly: true, appName: 'Native only', namespace: 'native', directory: '/native', prefix: 'Native',
      appKey: 'synthetic', redirectUri: window.location.href,
    }) });
    const sync = TestBed.inject(DropboxSyncService);
    await expect(sync.connect()).rejects.toMatchObject({ code: 'unsupported-platform' });
    expect(open).not.toHaveBeenCalled();
  } finally { open.mockRestore(); }
});

it('rejects plaintext at strict preview and apply boundaries and restores authenticated history', async () => {
  let strict = false;
  const { service, remote, adapter, value } = setup(undefined, false, false, () => undefined, () => strict);
  const snapshot = vi.spyOn(adapter, 'snapshot');
  const preview = vi.spyOn(adapter, 'preview');
  const apply = vi.spyOn(adapter, 'applyRestore');
  const signal = new AbortController().signal;
  const plain = new Blob(['historical fixture']);
  await service.connect();
  const raw = await remote.create('/test/Test.ards', plain, signal);
  await service.previewRestore(raw, undefined, true);
  strict = true;
  await expect(service.restore('replace')).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(apply).not.toHaveBeenCalled();
  snapshot.mockClear();
  preview.mockClear();
  const compressed = await encodeBackup(plain, 8192, 8192, undefined, true);
  await remote.create('/test/Test-1-10000000-0000-4000-8000-000000000000.ards', compressed, signal);
  await service.refresh();
  for (const file of service.history()) {
    await expect(service.previewRestore(file)).rejects.toMatchObject({ code: 'invalid-backup' });
  }
  expect(snapshot).not.toHaveBeenCalled();
  expect(preview).not.toHaveBeenCalled();
  const password = 'Synthetic backup history phrase';
  const stored = await encodeBackup(plain, 8192, 8192, password, true);
  await remote.create('/test/Test-2-20000000-0000-4000-8000-000000000000.ards', stored, signal);
  await service.refresh();
  const head = service.history().find(file => file.path.includes('Test-2-'))!;
  await expect(service.previewRestore(head)).rejects.toMatchObject({ code: 'password-required' });
  await service.previewRestore(head, password);
  await service.restore('replace');
  expect(value()).toBe('historical fixture');
  expect(apply).toHaveBeenCalledTimes(1);
});

it('rejects a permissive preview when policy tightens during the local snapshot', async () => {
  let strict = false;
  const { service, remote, adapter } = setup(undefined, false, false, () => undefined, () => strict);
  const signal = new AbortController().signal;
  await service.connect();
  const file = await remote.create('/test/Test.ards', new Blob(['plain fixture']), signal);
  const preview = vi.spyOn(adapter, 'preview');
  const snapshot = await adapter.snapshot(signal);
  const started = deferred<void>();
  const release = deferred<typeof snapshot>();
  vi.spyOn(adapter, 'snapshot').mockImplementationOnce(() => {
    started.resolve();
    return release.promise;
  });

  const pending = service.previewRestore(file);
  await started.promise;
  strict = true;
  release.resolve(snapshot);

  await expect(pending).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(preview).not.toHaveBeenCalled();
  expect(service.restoreReview()).toBeNull();
});

it.each([
  { name: 'policy tightens', code: 'invalid-backup' },
  { name: 'the review is dismissed', code: 'cancelled' },
])('rejects a pending restore when $name during remote apply validation', async ({ code }) => {
  let strict = false;
  const { service, remote, adapter } = setup(undefined, false, false, () => undefined, () => strict);
  const signal = new AbortController().signal;
  await service.connect();
  const file = await remote.create('/test/Test.ards', new Blob(['plain fixture']), signal);
  await service.previewRestore(file);
  const apply = vi.spyOn(adapter, 'applyRestore');
  const account = await remote.account(signal);
  const started = deferred<void>();
  const release = deferred<typeof account>();
  vi.spyOn(remote, 'account').mockImplementationOnce(() => {
    started.resolve();
    return release.promise;
  });

  const pending = service.restore('replace');
  await started.promise;
  if (code === 'invalid-backup') strict = true;
  else service.dismissRestore();
  release.resolve(account);

  await expect(pending).rejects.toMatchObject({ code });
  expect(apply).not.toHaveBeenCalled();
  expect(service.restoreReview()).toBeNull();
});

it('writes compressed backups by default and preserves explicit opt-out without a duplicate sync', async () => {
  let enabled: boolean | undefined;
  const { service, remote, change } = setup(undefined, false, false, () => enabled);
  await service.connect();
  await service.createBackup();
  const signal = new AbortController().signal;
  const stored = await remote.download(service.history()[0], 8192, signal);
  expect(await stored.slice(0, 4).text()).toBe('ARGZ');
  enabled = false;
  await service.syncNow();
  expect(service.history()).toHaveLength(1);
  change('uncompressed revision');
  await service.createBackup();
  expect(await (await remote.download(service.history()[0], 8192, signal)).text()).toBe('uncompressed revision');
});

it('verifies an encrypted backup, deduplicates sync and requires a fresh local restore revision', async () => {
  const { service, change, value } = setup(undefined, true);
  const password = 'Saffron meadow quiet';
  await service.connect();
  await expect(service.createBackup()).rejects.toMatchObject({ code: 'password-required' });
  await expect(service.createBackup(password, 'typo')).rejects.toMatchObject({ code: 'password-policy' });
  await service.createBackup(password, password);
  expect(service.lastVerified()).not.toBeNull();
  await service.syncNow(password);
  expect(service.history().length).toBe(1);
  const [file] = service.history();
  await expect(service.previewRestore(file, 'wrong')).rejects.toMatchObject({ code: 'wrong-password' });
  await service.previewRestore(file, password);
  change('during review');
  await expect(service.restore('replace')).rejects.toMatchObject({ code: 'local-changed' });
  expect(value()).toBe('during review');
  await service.previewRestore(file, password);
  await service.restore('replace');
  expect(value()).toBe('first');
});

it('rotates after authenticating the previous head and preserves the old recovery point', async () => {
  const { service } = setup(undefined, true);
  await service.connect();
  await service.createBackup('Saffron meadow quiet', 'Saffron meadow quiet');
  const original = service.history()[0];
  await expect(service.rotatePassword('wrong', 'Cardamom valley rains', 'Cardamom valley rains'))
    .rejects.toMatchObject({ code: 'wrong-password' });
  expect(service.history().length).toBe(1);
  await service.rotatePassword('Saffron meadow quiet', 'Cardamom valley rains', 'Cardamom valley rains');
  expect(service.history().length).toBe(2);
  await service.previewRestore(original, 'Saffron meadow quiet');
  expect(service.restoreReview()?.summary).toBe('first');
  await expect(service.previewRestore(original, 'Saffron meadow quiet', true)).rejects.toMatchObject({ code: 'conflict' });
  await service.previewRestore(service.history()[0]);
  expect(service.restoreReview()?.summary).toBe('first');
});

it('scopes the browser password to host access and preserves the selected schedule on lock', async () => {
  const { service } = setup(undefined, true);
  await service.connect();
  const password = 'Saffron meadow quiet';
  await service.setBrowserSessionPassword(password, password);
  expect(service.history()).toHaveLength(0);
  await service.createBackup();
  await service.previewRestore(service.history()[0]);
  const schedule = { frequency: 'weekly', time: '04:10', weekday: 2, network: 'connected' } as const;
  service.setForegroundSchedule(schedule);
  service.setHostAccess(false);
  expect(service.account()).toBeNull();
  expect(service.restoreReview()).toBeNull();
  expect(service.hasSessionPassword()).toBe(false);
  expect(service.schedule()).toEqual(schedule);
  await expect(service.createBackup()).rejects.toMatchObject({ code: 'disconnected' });
  service.setHostAccess(true);
  await service.refresh();
  await expect(service.previewRestore(service.history()[0])).rejects.toMatchObject({ code: 'password-required' });
});

it('offers the verified journal head for unlock on reconnect without repeating a dismissed review', async () => {
  const { service, remote } = setup(undefined, true, true);
  const password = 'Saffron meadow quiet';
  const upload = vi.spyOn(remote, 'create');
  await service.connect();
  expect(service.claimHeadReview()).toBeUndefined();
  await service.createBackup(password, password);
  const [head] = service.history();
  expect(service.claimHeadReview()).toBeUndefined();
  await service.disconnect();
  await service.connect();
  expect(service.claimHeadReview()).toEqual(head);
  await expect(service.previewRestore(head, undefined, true)).rejects.toMatchObject({ code: 'password-required' });
  await service.previewRestore(head, password, true);
  await service.previewRestore(head, undefined, true);
  service.dismissRestore();
  expect(service.claimHeadReview()).toBeUndefined();
  expect(upload).toHaveBeenCalledTimes(1);
});

it('resumes the selected foreground schedule once on visibility return', async () => {
  const { service, remote } = setup();
  await service.connect();
  const create = vi.spyOn(remote, 'create');
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  try {
    const schedule = { frequency: 'daily', time: '00:00', weekday: 3, network: 'connected' } as const;
    service.setForegroundSchedule(schedule);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(create).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(service.history()).toHaveLength(1));
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(create).toHaveBeenCalledTimes(1);
    expect(service.schedule()).toEqual(schedule);
  } finally {
    visibility.mockRestore();
  }
});

it('requires the exact reviewed head and keeps previous history when resolving a conflict', async () => {
  const { service, remote } = setup();
  await service.connect();
  const first = await remote.create('/test/test.ards', new Blob(['different']), new AbortController().signal);
  await expect(service.syncNow()).rejects.toMatchObject({ code: 'conflict' });
  await expect(service.keepLocal({ ...first, revision: 'wrong' })).rejects.toMatchObject({ code: 'conflict' });
  await service.reviewKeepLocal(first);
  await service.keepLocal(first);
  expect(service.history().some(file => file.id === first.id)).toBe(true);
  expect(service.history().length).toBe(2);
});

it('rejects a keep-local confirmation if the local revision changes after review', async () => {
  const { service, remote, change } = setup();
  await service.connect();
  const first = await remote.create('/test/test.ards', new Blob(['different']), new AbortController().signal);
  await service.reviewKeepLocal(first);
  change('edited after review');
  await expect(service.keepLocal(first)).rejects.toMatchObject({ code: 'local-changed' });
  expect(service.history()).toHaveLength(1);
});

it('reports cancellation even when the transport throws a provider error during abort', async () => {
  let waiting!: () => void;
  const started = new Promise<void>(resolve => { waiting = resolve; });
  class DelayedRefresh extends MockDropboxTransport {
    hold = false;
    override async list(directory: string, signal: AbortSignal): Promise<readonly BackupEntry[]> {
      if (!this.hold) return super.list(directory, signal);
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new DropboxSyncError('provider')), { once: true });
        waiting();
      });
    }
  }
  const remote = new DelayedRefresh();
  const { service } = setup(remote);
  await service.connect();
  remote.hold = true;
  const refresh = service.refresh();
  const check = expect(refresh).rejects.toMatchObject({ code: 'cancelled' });
  await started;
  service.cancel();
  await check;
  expect(service.historyStale()).toBe(true);
});

it('rejects unverified receipts even after the provider claims the upload succeeded', async () => {
  class IncorrectReceipt extends MockDropboxTransport {
    override async create(path: string, bytes: Blob, signal: AbortSignal): Promise<BackupEntry> {
      const file = await super.create(path, bytes, signal);
      return { ...file, contentHash: await dropboxContentHash(new Blob(['not the uploaded bytes'])) };
    }
  }
  const { service } = setup(new IncorrectReceipt());
  await service.connect();
  await expect(service.createBackup()).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(service.lastVerified()).toBeNull();
});

it('selects a single local calendar slot per eligible day and respects weekly scheduling', () => {
  const daily = { frequency: 'daily', network: 'connected', weekday: 7, time: '03:00' } as const;
  const sunday = new Date(2026, 11, 13, 3);
  expect(foregroundSlot(daily, new Date(2026, 11, 13, 2, 59))).toBeNull();
  expect(foregroundSlot(daily, sunday)).toBe(foregroundSlot(daily, new Date(2026, 11, 13, 22)));
  expect(foregroundSlot({ ...daily, frequency: 'weekly' }, sunday)).not.toBeNull();
  expect(foregroundSlot({ ...daily, frequency: 'weekly' }, new Date(2026, 11, 14, 3))).toBeNull();
});
