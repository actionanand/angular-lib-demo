import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BackupEntry, DropboxDataAdapter, DropboxSyncError } from './contracts';
import { DropboxSyncService, provideDropboxSync } from './dropbox-sync.service';
import { MockDropboxTransport } from './mock-transport';
import { BrowserJournal } from './browser-journal';
import { BROWSER_TRANSPORT_FACTORY } from './browser-transport-provider';
import { encodeBackup, openBackup } from './protocol';

let remote: MockDropboxTransport;

const adapter: DropboxDataAdapter = {
  async snapshot() { return { revision: '1', fingerprint: 'fixture', bytes: new Blob(['synthetic fixture']) }; },
  async preview() { return { summary: 'Fixture' }; },
  async applyRestore() { throw new Error('Unexpected restore'); },
};
const signal = () => new AbortController().signal;
const gate = () => {
  let release!: () => void;
  const until = new Promise<void>(resolve => { release = resolve; });
  return { release, until };
};
const fixture = () => ({
  appName: 'Journal fixture', appKey: 'fixture', namespace: crypto.randomUUID(), directory: '/journal',
  prefix: 'Fixture', adapter,
});
function service(config: ReturnType<typeof fixture>) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [
    ...provideDropboxSync(config),
    { provide: BROWSER_TRANSPORT_FACTORY, useValue: async () => remote },
  ] });
  return TestBed.inject(DropboxSyncService);
}

async function interruptUpload(sync: DropboxSyncService, store: boolean) {
  const create = remote.create.bind(remote);
  const interrupt = vi.spyOn(remote, 'create').mockImplementationOnce(async (...args) => {
    if (store) await create(...args);
    throw new DropboxSyncError('network');
  });
  try { await expect(sync.createBackup()).rejects.toMatchObject({ code: 'network' }); }
  finally { interrupt.mockRestore(); }
}

it('reconciles a lost upload response after reload and verifies the exact stored bytes without another write', async () => {
  class LostReply extends MockDropboxTransport {
    override async create(path: string, data: Blob, cancel: AbortSignal): Promise<BackupEntry> {
      await super.create(path, data, cancel);
      throw new DropboxSyncError('network');
    }
  }
  remote = new LostReply();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const first = service(config);
    await first.connect();
    await expect(first.syncNow()).rejects.toMatchObject({ code: 'network' });
    expect(first.historyStale()).toBe(true);
    expect(journal.read()?.pending).toBe(true);

    const reloaded = service(config);
    await reloaded.refresh();
    expect(journal.read()?.pending).toBe(false);
    expect(reloaded.lastVerified()).not.toBeNull();
    await reloaded.syncNow();
    expect(reloaded.history().length).toBe(1);
  } finally { journal.clear(); }
});

it.each(['another device adds a backup', 'Android prunes the previous backup'])
  ('verifies an interrupted encrypted upload when %s and still requires explicit review', async change => {
    const config = { ...fixture(), passwordProtection: true };
    const password = 'Synthetic! recovery phrase';
    remote = new MockDropboxTransport();
    const journal = await BrowserJournal.open(window, config, 'demo');
    const create = remote.create.bind(remote);
    const list = remote.list.bind(remote);
    try {
      const sync = service(config);
      await sync.connect();
      await sync.createBackup(password, password);
      const [previous] = sync.history();
      remote.create = async (...args) => {
        await create(...args);
        throw new DropboxSyncError('network');
      };
      await expect(sync.createBackup()).rejects.toMatchObject({ code: 'network' });
      const pending = journal.read()!;
      expect(pending.pending).toBe(true);
      remote.create = create;
      const external = change.startsWith('another') ? await create('/journal/Fixture.ards',
        await encodeBackup(new Blob(['second device']), 8192, 8192, password, true), signal()) : undefined;
      remote.list = async (...args) => (await list(...args))
        .filter(file => external || file.id !== previous.id)
        .map(file => file.id === external?.id ? { ...file, modifiedAt: '2090-01-01T00:00:00Z' } : file);

      const reloaded = service(config);
      await reloaded.refresh();
      expect(journal.read()).toEqual({ ...pending, pending: false });
      expect(reloaded.browserRecovery()).toBe('conflict');
      await expect(reloaded.createBackup()).rejects.toMatchObject({ code: 'conflict' });
      const head = reloaded.history()[0];
      await reloaded.reviewKeepLocal(head);
      await reloaded.keepLocal(head, password, password);
      expect(journal.read()?.pending).toBe(false);
      const uploaded = reloaded.lastUploaded()!;
      expect(uploaded.path.toLowerCase()).not.toBe(pending.receipt.path);
      expect(await (await openBackup(await remote.download(uploaded, 8192, signal()), 8192, password)).text())
        .toBe('synthetic fixture');
      expect((await remote.list('/journal', signal())).map(file => file.path.toLowerCase())).toContain(pending.receipt.path);
    } finally { journal.clear(); }
  });

it('records a verified receipt but rejects an upload when a competing file appeared before final verification', async () => {
  class CompetingHistory extends MockDropboxTransport {
    override async create(path: string, data: Blob, cancel: AbortSignal) {
      const receipt = await super.create(path, data, cancel);
      await super.create('/journal/Fixture.ards', new Blob(['different']), cancel);
      return receipt;
    }
  }
  remote = new CompetingHistory();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const sync = service(config);
    await sync.connect();
    await expect(sync.syncNow()).rejects.toMatchObject({ code: 'conflict' });
    expect(journal.read()?.pending).toBe(false);
    expect(sync.lastVerified()).toBeNull();
    await sync.refresh();
    expect(sync.error()).toBe('conflict');
    await expect(sync.abandonBrowserUpload(true)).rejects.toMatchObject({ code: 'conflict' });
  } finally { journal.clear(); }
});

it.each(['pruned', 'all deleted', 'file replaced'] as const)
  ('retains a pending receipt and blocks writes when previous history is %s', async change => {
    remote = new MockDropboxTransport();
    const config = fixture();
    const journal = await BrowserJournal.open(window, config, 'demo');
    try {
      const sync = service(config);
      await sync.connect();
      await sync.createBackup();
      const [previous] = sync.history();
      await interruptUpload(sync, true);
      const pending = journal.read()!;
      const list = remote.list.bind(remote);
      const recorded = (await list('/journal', signal())).find(file => file.path.toLowerCase() === pending.receipt.path)!;
      const external = change === 'pruned'
        ? await remote.create('/journal/Fixture.ards', new Blob(['other device']), signal()) : undefined;
      remote.list = async (...args) => (await list(...args)).flatMap(file => {
        if (file.id === recorded.id && change === 'file replaced') return [{ ...file, contentHash: 'f'.repeat(64) }];
        return file.id === external?.id || (file.id === previous.id && change === 'file replaced') ? [file] : [];
      });
      const create = vi.spyOn(remote, 'create');
      await sync.refresh();
      expect(sync.browserUploadRecovery()).toBe(change === 'file replaced' ? 'different-file' : 'missing');
      expect(sync.canAbandonBrowserUpload()).toBe(false);
      await expect(sync.abandonBrowserUpload(true)).rejects.toMatchObject({ code: 'conflict' });
      if (external) {
        await sync.reviewKeepLocal(external);
        await expect(sync.keepLocal(external)).rejects.toMatchObject({ code: 'conflict' });
      } else if (change === 'all deleted') {
        await expect(sync.reviewEmptyBackupHistory()).rejects.toMatchObject({ code: 'conflict' });
      }
      expect(journal.read()).toEqual(pending);
      expect(create).not.toHaveBeenCalled();
    } finally { journal.clear(); }
  });

it('preserves unreadable journal bytes and blocks upload and abandonment', async () => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  const keys = new Set(Object.keys(localStorage));
  try {
    journal.save({ pending: true, listing: '[]', receipt: { path: '/journal/fixture.ards', size: 1, contentHash: '0'.repeat(64) } });
    const key = Object.keys(localStorage).find(entry => !keys.has(entry))!;
    const corrupt = '{"pending":true';
    localStorage.setItem(key, corrupt);
    const sync = service(config);
    const create = vi.spyOn(remote, 'create');
    await sync.connect();
    expect(sync.browserUploadRecovery()).toBe('unreadable');
    expect(sync.canAbandonBrowserUpload()).toBe(false);
    await expect(sync.createBackup()).rejects.toMatchObject({ code: 'pending-upload' });
    await expect(sync.abandonBrowserUpload(true)).rejects.toMatchObject({ code: 'conflict' });
    expect(localStorage.getItem(key)).toBe(corrupt);
    expect(create).not.toHaveBeenCalled();
  } finally { journal.clear(); }
});

it.each(['network', 'invalid-backup'] as const)('keeps an exact receipt pending after %s and verifies on refresh', async failure => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const sync = service(config);
    await sync.connect();
    await interruptUpload(sync, true);
    const pending = journal.read()!;
    const download = vi.spyOn(remote, 'download');
    if (failure === 'network') download.mockRejectedValueOnce(new DropboxSyncError('network'));
    else download.mockResolvedValueOnce(new Blob(['corrupt transfer']));
    await expect(sync.refresh()).rejects.toMatchObject({ code: failure });
    expect(sync.browserUploadRecovery()).toBe(failure === 'network' ? 'unverified' : 'different-file');
    expect(sync.canAbandonBrowserUpload()).toBe(false);
    expect(journal.read()).toEqual(pending);
    await sync.refresh();
    expect(journal.read()?.pending).toBe(false);
    expect(sync.browserRecovery()).toBeNull();
    expect(sync.lastVerified()).not.toBeNull();
  } finally { journal.clear(); }
});

it.each(['account changed', 'host locked'] as const)('does not settle an upload receipt after the %s during verification', async event => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  const otherJournal = await BrowserJournal.open(window, config, 'other');
  const downloaded = gate();
  const release = gate();
  try {
    const sync = service(config);
    await sync.connect();
    await interruptUpload(sync, true);
    const pending = journal.read()!;
    const download = remote.download.bind(remote);
    vi.spyOn(remote, 'download').mockImplementationOnce(async (...args) => {
      const bytes = await download(...args);
      downloaded.release();
      await release.until;
      return bytes;
    });
    const recovery = sync.refresh();
    await downloaded.until;
    if (event === 'account changed') vi.spyOn(remote, 'account').mockResolvedValue({ id: 'other', name: 'Other fixture' });
    else sync.setHostAccess(false);
    release.release();
    await expect(recovery).rejects.toMatchObject({ code: event === 'account changed' ? 'disconnected' : 'cancelled' });
    expect(journal.read()).toEqual(pending);
    expect(otherJournal.read()).toBeUndefined();
    expect(sync.account()).toBeNull();
  } finally { release.release(); journal.clear(); otherJournal.clear(); }
});

it('requires another review if history changes during receipt verification and again after keep-local review', async () => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const sync = service(config);
    await sync.connect();
    await interruptUpload(sync, true);
    const pending = journal.read()!;
    const download = remote.download.bind(remote);
    vi.spyOn(remote, 'download').mockImplementationOnce(async (...args) => {
      const verified = await download(...args);
      await remote.create('/journal/Fixture.ards', new Blob(['new daily backup']), signal());
      return verified;
    });
    await sync.refresh();
    expect(journal.read()).toEqual({ ...pending, pending: false });
    expect(sync.browserRecovery()).toBe('conflict');
    const head = sync.history()[0];
    await sync.reviewKeepLocal(head);
    await remote.create('/journal/Fixture-1-10000000-0000-4000-8000-000000000000.ards', new Blob(['another backup']), signal());
    const create = vi.spyOn(remote, 'create');
    await expect(sync.keepLocal(head)).rejects.toMatchObject({ code: 'conflict' });
    expect(create).not.toHaveBeenCalled();
    expect(journal.read()).toEqual({ ...pending, pending: false });
  } finally { journal.clear(); }
});

it('requires empty-history approval when a read-back verified file disappears during the final listing', async () => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const sync = service(config);
    await sync.connect();
    await interruptUpload(sync, true);
    const pending = journal.read()!;
    const download = remote.download.bind(remote);
    const list = remote.list.bind(remote);
    vi.spyOn(remote, 'download').mockImplementationOnce(async (...args) => {
      const bytes = await download(...args);
      remote.list = async (...params) => (await list(...params)).filter(file => file.path.toLowerCase() !== pending.receipt.path);
      return bytes;
    });
    await sync.refresh();
    expect(journal.read()).toEqual({ ...pending, pending: false });
    expect(sync.history()).toEqual([]);
    expect(sync.browserRecovery()).toBe('conflict');
    expect(sync.canAbandonBrowserUpload()).toBe(false);
    await expect(sync.createBackup()).rejects.toMatchObject({ code: 'conflict' });
    await sync.reviewEmptyBackupHistory();
    await sync.createBackupAfterEmptyReview();
    expect(sync.history()).toHaveLength(1);
  } finally { journal.clear(); }
});

it('consumes an explicit abandonment once across simultaneous submissions and browser tabs', async () => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  const left = service(config);
  const tab = createEnvironmentInjector(provideDropboxSync(config), TestBed.inject(EnvironmentInjector));
  try {
    const right = tab.get(DropboxSyncService);
    await left.connect();
    await interruptUpload(left, false);
    await Promise.all([left.refresh(), right.refresh()]);
    expect(left.canAbandonBrowserUpload()).toBe(true);
    expect(right.canAbandonBrowserUpload()).toBe(true);
    const outcomes = await Promise.allSettled([left.abandonBrowserUpload(true), left.abandonBrowserUpload(true), right.abandonBrowserUpload(true)]);
    const successful = outcomes.filter(outcome => outcome.status === 'fulfilled');
    const rejected = outcomes.flatMap(outcome => outcome.status === 'rejected' ? [outcome.reason.code] : []);
    expect(successful).toHaveLength(1);
    expect(rejected.sort()).toEqual(['busy', 'conflict']);
    expect(journal.read()).toBeUndefined();
    await left.refresh();
    await left.createBackup();
    expect(left.history()).toHaveLength(1);
  } finally { tab.destroy(); journal.clear(); }
});

it('does not abandon a later interrupted upload using another tab’s earlier review', async () => {
  remote = new MockDropboxTransport();
  const config = fixture();
  const journal = await BrowserJournal.open(window, config, 'demo');
  const left = service(config);
  const tab = createEnvironmentInjector(provideDropboxSync(config), TestBed.inject(EnvironmentInjector));
  try {
    const right = tab.get(DropboxSyncService);
    await left.connect();
    await interruptUpload(left, false);
    await Promise.all([left.refresh(), right.refresh()]);
    await left.abandonBrowserUpload(true);
    await interruptUpload(left, false);
    const replacement = journal.read();
    await expect(right.abandonBrowserUpload(true)).rejects.toMatchObject({ code: 'conflict' });
    expect(journal.read()).toEqual(replacement);
    expect(right.canAbandonBrowserUpload()).toBe(true);
  } finally { tab.destroy(); journal.clear(); }
});

it('scopes persisted metadata by account and serializes same-scope writers', async () => {
  const config = fixture();
  const a = await BrowserJournal.open(window, config, 'account-a');
  const a2 = await BrowserJournal.open(window, config, 'account-a');
  const b = await BrowserJournal.open(window, config, 'account-b');
  try {
    a.save({ pending: true, listing: '[]',
      receipt: { path: '/journal/fixture.ards', size: 1, contentHash: '0'.repeat(64) } });
    expect(b.read()).toBeUndefined();
    let unlock!: () => void;
    let started!: () => void;
    const hold = new Promise<void>(resolve => { unlock = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    const trace: number[] = [];
    const first = a.lock(signal(), async () => { trace.push(1); started(); await hold; trace.push(2); });
    await entered;
    const second = a2.lock(signal(), async () => { trace.push(3); });
    unlock();
    await Promise.all([first, second]);
    expect(trace).toEqual([1, 2, 3]);
  } finally { a.clear(); b.clear(); }
});

it.each(['latest', 'historical', 'merge'] as const)('records the verified head after a %s restore', async scenario => {
  remote = new MockDropboxTransport();
  let value = 'original';
  let revision = 0;
  const config = { ...fixture(), adapter: {
    async snapshot() { return { revision: String(revision), fingerprint: value, bytes: new Blob([value]) }; },
    async preview() { return { summary: 'Fixture', canMerge: true }; },
    async applyRestore(bytes, mode, expected) {
      expect(expected).toBe(String(revision));
      value = mode === 'merge' ? value + '+' + await bytes.text() : await bytes.text();
      revision++;
    },
  } satisfies DropboxDataAdapter };
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const first = service(config);
    await first.connect();
    await first.syncNow();
    const [original] = first.history();
    // Seed another device's newer managed file, independent of the first client's journal.
    const external = await remote.create('/journal/Fixture.ards', new Blob(['external']), signal());
    // Avoid a same-millisecond tie making the original the head.
    const list = remote.list.bind(remote);
    remote.list = async (...args) => (await list(...args)).map(file =>
      file.id === external.id ? { ...file, modifiedAt: '2090-01-01T00:00:00Z' } : file);
    await expect(first.syncNow()).rejects.toMatchObject({ code: 'conflict' });
    await first.previewRestore(scenario === 'historical' ? original : external);
    await first.restore(scenario === 'merge' ? 'merge' : 'replace');
    expect(value).toBe(scenario === 'latest' ? 'external' : scenario === 'historical' ? 'original' : 'original+external');
    expect(journal.read()).toMatchObject({ pending: false, receipt: { contentHash: external.contentHash } });
    await first.disconnect();
    const reconnected = service(config);
    await reconnected.connect();
    expect(reconnected.error()).toBeNull();
    await reconnected.syncNow();
    expect(reconnected.history()).toHaveLength(scenario === 'latest' ? 2 : 3);
  } finally { journal.clear(); }
});

it('enforces adapter restore capabilities even if the caller bypasses the panel', async () => {
  remote = new MockDropboxTransport();
  const sync = service({ ...fixture(), adapter: { ...adapter,
    async preview() { return { summary: 'Preview only', canReplace: false, canMerge: false }; },
  } });
  await sync.connect();
  const file = await remote.create('/journal/Fixture.ards', new Blob(['external']), signal());
  await sync.previewRestore(file);
  await expect(sync.restore('replace')).rejects.toMatchObject({ code: 'conflict' });
  await sync.previewRestore(file);
  await expect(sync.restore('merge')).rejects.toMatchObject({ code: 'conflict' });
});

it('preserves an unresolved upload through restore and a keep-local attempt', async () => {
  remote = new MockDropboxTransport();
  const config = { ...fixture(), adapter: { ...adapter, async applyRestore() {} } };
  const journal = await BrowserJournal.open(window, config, 'demo');
  try {
    const pending = { pending: true, listing: '[]',
      receipt: { path: '/journal/fixture-lost.ards', size: 1, contentHash: '0'.repeat(64) } };
    journal.save(pending);
    const sync = service(config);
    await sync.connect();
    const file = await remote.create('/journal/Fixture.ards', new Blob(['external']), signal());
    await sync.previewRestore(file);
    await sync.restore('replace');
    expect(journal.read()).toEqual(pending);
    await sync.reviewKeepLocal(file);
    await expect(sync.keepLocal(file)).rejects.toMatchObject({ code: 'conflict' });
    expect(journal.read()).toEqual(pending);
  } finally { journal.clear(); }
});
