import { TestBed } from '@angular/core/testing';
import { BACKUP_DATASET_GATE, BackupDataAdapter, DropboxSyncError, encodeBackup, openBackup } from '@ng-ar/backup-core';
import { beforeEach, expect, it, vi } from 'vitest';
import { ManualBackupService, provideManualBackup } from './manual-backup.service';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}

const originalPassword = 'River stone and pine';
const newPassword = 'A distinct meadow phrase';
let current: string;
let revision: number;
let adapter: BackupDataAdapter;

beforeEach(() => {
  current = 'synthetic notes';
  revision = 1;
  adapter = {
    snapshot: vi.fn(async () => ({ bytes: new Blob([current]), revision: String(revision), fingerprint: current })),
    async preview(bytes) { return { summary: await bytes.text(), canReplace: true, canMerge: true }; },
    async applyRestore(bytes, mode, expected, signal) {
      const replacement = await bytes.text();
      signal.throwIfAborted();
      if (expected !== String(revision)) throw new DropboxSyncError('local-changed');
      current = mode === 'merge' ? current + replacement : replacement;
      revision++;
    },
  };
  TestBed.configureTestingModule({ providers: provideManualBackup({ appName: 'Synthetic notes', namespace: 'notes', adapter }) });
});

it('enforces strict filename and authenticated-content policies without legacy fallback', async () => {
  const legacyDecode = vi.fn(async () => new Blob(['legacy overwrite']));
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Strict fixture', namespace: 'notes', adapter, restoreExtensions: ['.BKCN'],
    legacyExtensions: ['bkcn'], legacyDecode, requireEncryptedRestore: true, passwordProtection: false,
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const preview = vi.spyOn(adapter, 'preview');
  const plain = new Blob(['verified fixture']);
  const compressed = await encodeBackup(plain, 8192, 8192, undefined, true);
  const encrypted = await encodeBackup(plain, 8192, 8192, originalPassword, true);
  const damaged = new Uint8Array(await encrypted.arrayBuffer());
  damaged[damaged.length - 1] ^= 1;
  const unsupported = new Uint8Array(await encrypted.arrayBuffer());
  unsupported[8] = 99;
  expect(manual.restoreFileAccept).toBe('.bkcn');
  for (const [bytes, filename, code, password] of [
    [encrypted, 'archive.cnbak', 'invalid-backup', undefined],
    [plain, 'archive.bkcn', 'invalid-backup', undefined],
    [compressed, 'archive.bkcn', 'invalid-backup', undefined],
    [encrypted.slice(0, -1), 'archive.bkcn', 'invalid-backup', undefined],
    [unsupported, 'archive.bkcn', 'unsupported-encryption', undefined],
    [damaged, 'archive.bkcn', 'wrong-password', originalPassword],
  ] as const) {
    await expect(manual.preview(new File([bytes], filename), password)).rejects.toMatchObject({ code });
  }
  expect(adapter.snapshot).not.toHaveBeenCalled();
  expect(preview).not.toHaveBeenCalled();
  expect(legacyDecode).not.toHaveBeenCalled();
  await expect(manual.prepare()).resolves.toMatchObject({ encrypted: false });
  const review = await manual.preview(new File([encrypted], 'archive.BKCN'), originalPassword);
  await manual.restore(review.id, 'replace', true);
  expect(current).toBe('verified fixture');
});

it('blocks the legacy decoder when encrypted-only policy is enabled during file inspection', async () => {
  let strict = false;
  const legacyDecode = vi.fn(async () => new Blob(['legacy notes']));
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Legacy fixture', namespace: 'notes', adapter, legacyExtensions: ['cnbak'], legacyDecode,
    get requireEncryptedRestore() { return strict; },
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const preview = vi.spyOn(adapter, 'preview');
  const apply = vi.spyOn(adapter, 'applyRestore');
  const file = new File(['plain legacy data'], 'archive.cnbak');
  const header = file.slice(0, 4);
  const headerBytes = await header.arrayBuffer();
  const started = deferred<void>();
  const inspected = deferred<ArrayBuffer>();
  vi.spyOn(file, 'slice').mockReturnValueOnce(header);
  vi.spyOn(header, 'arrayBuffer').mockImplementationOnce(() => {
    started.resolve();
    return inspected.promise;
  });

  const pending = manual.preview(file);
  await started.promise;
  strict = true;
  inspected.resolve(headerBytes);

  await expect(pending).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(legacyDecode).not.toHaveBeenCalled();
  expect(preview).not.toHaveBeenCalled();
  expect(apply).not.toHaveBeenCalled();
  expect(manual.review()).toBeNull();
});

it('previews and restores configured legacy data while the policy remains permissive', async () => {
  const legacyDecode = vi.fn(async () => new Blob(['decoded legacy notes']));
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Legacy fixture', namespace: 'notes', adapter, legacyExtensions: ['.cnbak'], legacyDecode,
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const file = new File(['legacy data'], 'archive.CNBAK');

  const review = await manual.preview(file, originalPassword);
  expect(legacyDecode).toHaveBeenCalledExactlyOnceWith(file, originalPassword, expect.any(AbortSignal));
  expect(review.summary).toBe('decoded legacy notes');
  await manual.restore(review.id, 'replace', true);
  expect(current).toBe('decoded legacy notes');
});

it('rejects a permissive review if the browser policy becomes strict before apply', async () => {
  let strict = false;
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Strict fixture', namespace: 'notes', adapter, get requireEncryptedRestore() { return strict; },
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const apply = vi.spyOn(adapter, 'applyRestore');
  const review = await manual.preview(new File(['plain fixture'], 'archive.ards'));
  strict = true;
  await expect(manual.restore(review.id, 'replace', true)).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(apply).not.toHaveBeenCalled();
});

it('rejects a permissive preview when policy tightens during the local snapshot', async () => {
  let strict = false;
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Strict fixture', namespace: 'notes', adapter, get requireEncryptedRestore() { return strict; },
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const preview = vi.spyOn(adapter, 'preview');
  const snapshot = await adapter.snapshot(new AbortController().signal);
  const started = deferred<void>();
  const release = deferred<typeof snapshot>();
  vi.mocked(adapter.snapshot).mockImplementationOnce(() => {
    started.resolve();
    return release.promise;
  });

  const pending = manual.preview(new File(['plain fixture'], 'archive.ards'));
  await started.promise;
  strict = true;
  release.resolve(snapshot);

  await expect(pending).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(preview).not.toHaveBeenCalled();
  expect(manual.review()).toBeNull();
});

it('rejects a permissive review when policy tightens during the final snapshot', async () => {
  let strict = false;
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Strict fixture', namespace: 'notes', adapter, get requireEncryptedRestore() { return strict; },
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const review = await manual.preview(new File(['plain fixture'], 'archive.ards'));
  const apply = vi.spyOn(adapter, 'applyRestore');
  const snapshot = await adapter.snapshot(new AbortController().signal);
  const started = deferred<void>();
  const release = deferred<typeof snapshot>();
  vi.mocked(adapter.snapshot).mockImplementationOnce(() => {
    started.resolve();
    return release.promise;
  });

  const pending = manual.restore(review.id, 'replace', true);
  await started.promise;
  strict = true;
  release.resolve(snapshot);

  await expect(pending).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(apply).not.toHaveBeenCalled();
  expect(manual.review()).toBeNull();
});

it('generates a restorable name using the first allowed extension when extension is omitted', async () => {
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Note backups', namespace: 'notes', adapter, passwordProtection: false, restoreExtensions: ['.BKCN', 'notes'],
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const prepared = await manual.prepare();
  expect(prepared.filename).toMatch(/^Backup-[^.]+\.bkcn$/);
});

it('retains the default extension when the allowlist includes it', async () => {
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Note backups', namespace: 'notes', adapter, passwordProtection: false, restoreExtensions: ['bkcn', 'ARDS'],
  }) });
  const manual = TestBed.inject(ManualBackupService);
  await expect(manual.prepare()).resolves.toMatchObject({ filename: expect.stringMatching(/\.ards$/) });
});

it.each([
  { extension: 'ards' },
  { filename: () => 'notes.cnbak' },
  { filename: () => 'notes.bkcn.exe' },
  { filename: () => '../notes.bkcn' },
  { filename: () => ' notes.bkcn' },
  { filename: () => 'notes\u202e.bkcn' },
])('rejects filename settings that would produce a disallowed backup %#', async naming => {
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Note backups', namespace: 'notes', adapter, passwordProtection: false, restoreExtensions: ['bkcn'], ...naming,
  }) });
  const manual = TestBed.inject(ManualBackupService);
  await expect(manual.prepare()).rejects.toMatchObject({ code: 'configuration' });
  expect(adapter.snapshot).not.toHaveBeenCalled();
  expect(manual.prepared()).toBeNull();
});

it('writes to an allowed picker filename and rejects a disallowed rename before opening a stream', async () => {
  TestBed.configureTestingModule({ providers: provideManualBackup({
    appName: 'Note backups', namespace: 'notes', adapter, passwordProtection: false,
    filename: () => 'notes.BKCN', restoreExtensions: ['bkcn'],
  }) });
  const manual = TestBed.inject(ManualBackupService);
  const prepared = await manual.prepare();
  const createWritable = vi.fn(async () => ({
    write: vi.fn(async (_file: File) => undefined), close: vi.fn(async () => undefined),
  }));
  const select = vi.fn().mockResolvedValueOnce({ name: 'renamed.cnbak', createWritable })
    .mockResolvedValueOnce({ name: 'renamed.BKCN', createWritable });
  const picker = Object.getOwnPropertyDescriptor(window, 'showSaveFilePicker');
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: select });
  try {
    await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'invalid-backup' });
    expect(createWritable).not.toHaveBeenCalled();
    await expect(manual.save(prepared.id)).resolves.toBe('saved');
    expect(createWritable).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenLastCalledWith({ suggestedName: 'notes.BKCN' });
  } finally {
    if (picker) Object.defineProperty(window, 'showSaveFilePicker', picker);
    else Reflect.deleteProperty(window, 'showSaveFilePicker');
  }
});

it('uses one prepared file for repeated offline saves and reuses the session password', async () => {
  const manual = TestBed.inject(ManualBackupService);
  await expect(manual.prepare()).rejects.toMatchObject({ code: 'password-required' });
  await manual.setPassword(originalPassword, originalPassword);
  const prepared = await manual.prepare();
  const urls: Blob[] = [];
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { if (blob instanceof Blob) urls.push(blob); return 'blob:test'; });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  const picker = Object.getOwnPropertyDescriptor(window, 'showSaveFilePicker');
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: undefined });
  try {
    await expect(manual.save(prepared.id)).resolves.toBe('download-started');
    await expect(manual.save(prepared.id)).resolves.toBe('download-started');
  } finally {
    click.mockRestore();
    create.mockRestore();
    if (picker) Object.defineProperty(window, 'showSaveFilePicker', picker);
    else Reflect.deleteProperty(window, 'showSaveFilePicker');
  }
  expect(adapter.snapshot).toHaveBeenCalledTimes(1);
  expect(urls[0]).toBe(urls[1]);
  expect(await (await openBackup(urls[0], 8192, originalPassword)).text()).toBe(current);
  manual.discardPrepared(prepared.id);
  await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'conflict' });
  await expect(manual.prepare()).resolves.toMatchObject({ encrypted: true });
});

it('restores with a historical password without changing the current credential', async () => {
  const manual = TestBed.inject(ManualBackupService);
  await manual.setPassword(originalPassword, originalPassword);
  await manual.changePassword(originalPassword, newPassword, newPassword);
  const stored = await encodeBackup(new Blob(['historical notes']), 8192, 8192, originalPassword, true);
  await expect(manual.preview(new File([stored], 'historical.ards'))).rejects.toMatchObject({ code: 'wrong-password' });
  const review = await manual.retryPreview(originalPassword);
  expect(current).toBe('synthetic notes');
  await manual.restore(review.id, 'replace', true);
  expect(current).toBe('historical notes');
  await manual.changePassword(newPassword, originalPassword, originalPassword);
  await manual.resetPassword(newPassword, newPassword, true);
  expect(await manual.refreshPasswordState()).toBe('configured');
});

it('fences stale reviews and revokes prepared files and passwords on host lock', async () => {
  const manual = TestBed.inject(ManualBackupService);
  await manual.setPassword(originalPassword, originalPassword);
  const prepared = await manual.prepare();
  const review = await manual.preview(new File(['archived notes'], 'archive.ards'));
  revision++;
  await expect(manual.restore(review.id, 'replace', true)).rejects.toMatchObject({ code: 'local-changed' });
  expect(current).toBe('synthetic notes');
  manual.setHostAccess(false);
  expect(manual.prepared()).toBeNull();
  expect(manual.review()).toBeNull();
  await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'permission' });
  manual.setHostAccess(true);
  expect(await manual.refreshPasswordState()).toBe('not-configured');
});

it('cancels a pending review when the caller dismisses it', async () => {
  const manual = TestBed.inject(ManualBackupService);
  let finishReview!: (review: { summary: string; canReplace: boolean }) => void;
  let reviewStarted!: () => void;
  const started = new Promise<void>(resolve => { reviewStarted = resolve; });
  vi.spyOn(adapter, 'preview').mockImplementation(() => new Promise(resolve => {
    finishReview = resolve;
    reviewStarted();
  }));
  const pending = manual.preview(new File(['synthetic archive'], 'archive.ards'));
  await started;
  manual.dismissRestore();
  finishReview({ summary: 'previous selection', canReplace: true });
  await expect(pending).rejects.toMatchObject({ code: 'cancelled' });
  expect(manual.review()).toBeNull();
});

it('keeps a dismissed restore from reaching the transaction and rejects denied modes', async () => {
  const manual = TestBed.inject(ManualBackupService);
  vi.spyOn(adapter, 'preview').mockResolvedValueOnce({ summary: 'read only', canReplace: false, canMerge: false });
  const file = new File(['synthetic archive'], 'archive.ards');
  let review = await manual.preview(file);
  await expect(manual.restore(review.id, 'replace', true)).rejects.toMatchObject({ code: 'conflict' });
  await expect(manual.restore(review.id, 'merge', true)).rejects.toMatchObject({ code: 'conflict' });
  review = await manual.preview(file);
  const snapshot = await adapter.snapshot(new AbortController().signal);
  vi.mocked(adapter.snapshot).mockImplementationOnce(async () => {
    manual.dismissRestore();
    return snapshot;
  });
  await expect(manual.restore(review.id, 'replace', true)).rejects.toMatchObject({ code: 'cancelled' });
  expect(current).toBe('synthetic notes');
});

it('blocks preparation and review while another operation owns the dataset', async () => {
  const manual = TestBed.inject(ManualBackupService);
  const release = TestBed.inject(BACKUP_DATASET_GATE).acquire(adapter);
  try {
    await expect(manual.prepare()).rejects.toMatchObject({ code: 'busy' });
    await expect(manual.preview(new File(['synthetic archive'], 'archive.ards'))).rejects.toMatchObject({ code: 'busy' });
    expect(adapter.snapshot).not.toHaveBeenCalled();
  } finally {
    release();
  }
  await expect(manual.preview(new File(['synthetic archive'], 'archive.ards'))).resolves.toMatchObject({ summary: 'synthetic archive' });
});

it('reports browser share cancellation separately and reuses the prepared file', async () => {
  const manual = TestBed.inject(ManualBackupService);
  await manual.setPassword(originalPassword, originalPassword);
  const prepared = await manual.prepare();
  const share = vi.fn<Navigator['share']>().mockRejectedValueOnce(new DOMException('Fixture cancellation', 'AbortError'))
    .mockResolvedValueOnce(undefined);
  const canShare = vi.fn<Navigator['canShare']>().mockReturnValue(true);
  const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
  const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
  Object.defineProperties(navigator, {
    share: { configurable: true, value: share },
    canShare: { configurable: true, value: canShare },
  });
  try {
    await expect(manual.share(prepared.id)).resolves.toBe('cancelled');
    await expect(manual.share(prepared.id)).resolves.toBe('share-opened');
    expect(share.mock.calls[0][0]?.files?.[0]).toBe(share.mock.calls[1][0]?.files?.[0]);
    expect(adapter.snapshot).toHaveBeenCalledTimes(1);
  } finally {
    if (originalShare) Object.defineProperty(navigator, 'share', originalShare);
    else Reflect.deleteProperty(navigator, 'share');
    if (originalCanShare) Object.defineProperty(navigator, 'canShare', originalCanShare);
    else Reflect.deleteProperty(navigator, 'canShare');
  }
});

it('prevents an old save selection from writing after authorization is replaced', async () => {
  const manual = TestBed.inject(ManualBackupService);
  await manual.setPassword(originalPassword, originalPassword);
  const prepared = await manual.prepare();
  const createWritable = vi.fn();
  let selectLocation!: (handle: { createWritable: typeof createWritable }) => void;
  const choice = new Promise<{ createWritable: typeof createWritable }>(resolve => { selectLocation = resolve; });
  const picker = Object.getOwnPropertyDescriptor(window, 'showSaveFilePicker');
  const select = vi.fn(() => choice);
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: select });
  try {
    const saving = manual.save(prepared.id);
    expect(select).toHaveBeenCalled();
    manual.setHostAccess(false);
    manual.setHostAccess(true);
    selectLocation({ createWritable });
    await expect(saving).rejects.toMatchObject({ code: 'permission' });
    expect(createWritable).not.toHaveBeenCalled();
    await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'conflict' });
  } finally {
    if (picker) Object.defineProperty(window, 'showSaveFilePicker', picker);
    else Reflect.deleteProperty(window, 'showSaveFilePicker');
  }
});

it('keeps the prepared artifact after a document-provider denial', async () => {
  const manual = TestBed.inject(ManualBackupService);
  await manual.setPassword(originalPassword, originalPassword);
  const prepared = await manual.prepare();
  const picker = Object.getOwnPropertyDescriptor(window, 'showSaveFilePicker');
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true,
    value: async () => { throw new DOMException('Fixture provider denial', 'NotAllowedError'); },
  });
  try {
    await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'document-permission' });
    expect(manual.hostAccess()).toBe(true);
    expect(manual.prepared()).toBe(prepared);
  } finally {
    if (picker) Object.defineProperty(window, 'showSaveFilePicker', picker);
    else Reflect.deleteProperty(window, 'showSaveFilePicker');
  }
});
