import { TestBed } from '@angular/core/testing';
import { BackupEntry, DropboxDataAdapter, DropboxSyncError } from './contracts';
import { DropboxSyncService, provideDropboxSync } from './dropbox-sync.service';
import { MockDropboxTransport } from './mock-transport';
import { BrowserJournal } from './browser-journal';
import { BROWSER_TRANSPORT_FACTORY } from './browser-transport-provider';

let remote: MockDropboxTransport;

const adapter: DropboxDataAdapter = {
  async snapshot() { return { revision: '1', fingerprint: 'fixture', bytes: new Blob(['synthetic fixture']) }; },
  async preview() { return { summary: 'Fixture' }; },
  async applyRestore() { throw new Error('Unexpected restore'); },
};
const signal = () => new AbortController().signal;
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

it('does not reconcile a matching receipt when a competing managed file also appeared', async () => {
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
    expect(sync.lastVerified()).toBeNull();
    await sync.refresh();
    expect(sync.error()).toBe('conflict');
    await expect(sync.abandonBrowserUpload(true)).rejects.toMatchObject({ code: 'conflict' });
  } finally { journal.clear(); }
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
