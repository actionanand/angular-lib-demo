import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { ManualBackupConfig, ManualBackupService, provideManualBackup } from './manual-backup.service';

const { bridge } = vi.hoisted(() => ({ bridge: {
  bindAuthorization: vi.fn(), revokeAuthorization: vi.fn(async () => undefined), prepare: vi.fn(),
  save: vi.fn(), cancelDocument: vi.fn(), addListener: vi.fn(),
  release: vi.fn(async (_request: { id: string; namespace: string; authorization?: string }) => undefined),
  beginFile: vi.fn(), appendFile: vi.fn(async (_request: { offset: number; bytes: string }) => undefined),
  prepareFile: vi.fn(), pick: vi.fn(), decodeFile: vi.fn(),
  readFileChunk: vi.fn(), verifyAuthorization: vi.fn(), cancelFileOperation: vi.fn(),
  biometricAvailability: vi.fn(), authenticateBiometricReset: vi.fn(), releaseBiometricProof: vi.fn(), password: vi.fn(),
  passwordState: vi.fn(), stopBiometricAvailability: vi.fn(async () => undefined),
} }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'android', isPluginAvailable: () => true }, registerPlugin: () => bridge,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((complete, fail) => { resolve = complete; reject = fail; });
  return { promise, resolve, reject };
}

function setup(nativeFiles?: ManualBackupConfig['nativeFiles'], strict: boolean | (() => boolean) = false,
  legacy?: Pick<ManualBackupConfig, 'legacyExtensions' | 'legacyDecode'>) {
  vi.clearAllMocks();
  bridge.bindAuthorization.mockResolvedValue({ authorization: 'native-a' });
  const snapshot = vi.fn(async () => ({ bytes: new Blob(['notes']), revision: '1', fingerprint: 'notes' }));
  const preview = vi.fn(async (_bytes: Blob) => ({ summary: 'Notes' }));
  const applyRestore = vi.fn(async () => undefined);
  TestBed.configureTestingModule({ providers: provideManualBackup({
    namespace: 'notes', appName: 'Notes', nativeFiles, ...legacy,
    get requireEncryptedRestore() { return typeof strict === 'function' ? strict() : strict; },
    adapter: { snapshot, preview, applyRestore },
  }) });
  return { manual: TestBed.inject(ManualBackupService), snapshot, preview, applyRestore };
}

it('fails closed when the native bridge cannot attest to the strict policy', async () => {
  const { manual, snapshot, preview } = setup({}, true);
  await expect(manual.whenAuthorizationReady()).rejects.toMatchObject({ code: 'configuration' });
  await expect(manual.preview(new File(['fixture'], 'archive.ards'))).rejects.toMatchObject({ code: 'configuration' });
  expect(bridge.bindAuthorization).toHaveBeenCalledWith({ namespace: 'notes', requireEncryptedRestore: true });
  expect(bridge.revokeAuthorization).toHaveBeenCalledWith({ namespace: 'notes', authorization: 'native-a' });
  expect(bridge.decodeFile).not.toHaveBeenCalled();
  expect(snapshot).not.toHaveBeenCalled();
  expect(preview).not.toHaveBeenCalled();
});

it('rejects a permissive native review when policy tightens during final authorization verification', async () => {
  let strict = false;
  const { manual, applyRestore } = setup({}, () => strict);
  await manual.whenAuthorizationReady();
  bridge.pick.mockResolvedValue({ id: 'selection', filename: 'notes.ards', size: 5 });
  bridge.decodeFile.mockResolvedValue({ id: 'decoded', size: 5 });
  bridge.readFileChunk.mockResolvedValue({ bytes: btoa('notes') });
  bridge.verifyAuthorization.mockResolvedValue(undefined);
  const selection = await manual.pickNativeBackup();
  if (!selection) throw new Error('Missing selection');
  const review = await manual.preview(selection);
  const started = deferred<void>();
  const verified = deferred<void>();
  bridge.verifyAuthorization.mockImplementationOnce(() => {
    started.resolve();
    return verified.promise;
  });

  const pending = manual.restore(review.id, 'replace', true);
  await started.promise;
  strict = true;
  verified.resolve();

  await expect(pending).rejects.toMatchObject({ code: 'invalid-backup' });
  expect(applyRestore).not.toHaveBeenCalled();
  expect(manual.review()).toBeNull();
});

it.each([
  { change: 'selection release', code: 'cancelled' },
  { change: 'native grant revocation', code: 'permission' },
])('blocks the legacy callback after $change during a native read', async ({ code }) => {
  const legacyDecode = vi.fn(async () => new Blob(['decoded legacy notes']));
  const { manual, preview, applyRestore } = setup({}, false, { legacyExtensions: ['cnbak'], legacyDecode });
  await manual.whenAuthorizationReady();
  bridge.pick.mockResolvedValueOnce({ id: 'legacy-selection', filename: 'notes.cnbak', size: 5 });
  bridge.verifyAuthorization.mockResolvedValue(undefined);
  const reading = deferred<void>();
  const read = deferred<{ bytes: string }>();
  bridge.readFileChunk.mockImplementationOnce(() => {
    reading.resolve();
    return read.promise;
  });
  const selection = await manual.pickNativeBackup();
  if (!selection) throw new Error('Missing legacy selection');

  const pending = manual.preview(selection);
  await reading.promise;
  if (code === 'cancelled') manual.releaseNativeSelection(selection);
  else bridge.verifyAuthorization.mockRejectedValueOnce({ code: 'PERMISSION' });
  read.resolve({ bytes: btoa('notes') });

  await expect(pending).rejects.toMatchObject({ code });
  expect(legacyDecode).not.toHaveBeenCalled();
  expect(preview).not.toHaveBeenCalled();
  expect(applyRestore).not.toHaveBeenCalled();
  expect(manual.review()).toBeNull();
});

it('keeps the submitting biometric proof alive when a duplicate reset is rejected', async () => {
  const { manual } = setup();
  const commit = deferred<void>();
  bridge.addListener.mockResolvedValue({ remove: async () => undefined });
  bridge.biometricAvailability.mockResolvedValue({ status: 'AVAILABLE' });
  bridge.authenticateBiometricReset.mockResolvedValue({ id: 'one-use-proof' });
  bridge.releaseBiometricProof.mockResolvedValue(undefined);
  bridge.password.mockReturnValue(commit.promise);

  await manual.whenAuthorizationReady();
  await manual.observeBiometricAvailability();
  await manual.authenticateBiometricReset('Verify', 'Cancel');
  const password = 'Synthetic willow apricot grove';
  const submission = manual.resetPasswordWithBiometrics(password, password, true);
  await expect(manual.resetPasswordWithBiometrics(password, password, true)).rejects.toMatchObject({ code: 'busy' });
  expect(bridge.password).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ biometricProof: 'one-use-proof' }));
  expect(bridge.releaseBiometricProof).not.toHaveBeenCalled();

  commit.resolve(undefined);
  await expect(submission).resolves.toBeUndefined();
  expect(manual.credentialState()).toBe('configured');
  expect(bridge.releaseBiometricProof).toHaveBeenCalledExactlyOnceWith({
    namespace: 'notes', authorization: 'native-a', id: 'one-use-proof',
  });
});

it('retires only the native proof for this request and refuses to downgrade a reset', async () => {
  const { manual } = setup();
  const remove = vi.fn(async () => undefined);
  bridge.addListener.mockResolvedValue({ remove });
  bridge.biometricAvailability.mockResolvedValue({ status: 'AVAILABLE' });
  bridge.authenticateBiometricReset.mockResolvedValueOnce({ id: 'retired' }).mockResolvedValueOnce({ id: 'fresh' });
  bridge.password.mockResolvedValue(undefined);
  await manual.whenAuthorizationReady();
  await manual.observeBiometricAvailability();
  await manual.authenticateBiometricReset('Verify', 'Cancel');
  expect(manual.biometricResetVerified()).toBe(true);
  const [, oldRetirement] = bridge.addListener.mock.lastCall!;
  const [oldRequest] = bridge.authenticateBiometricReset.mock.lastCall!;
  oldRetirement({ ...oldRequest, id: 'retired', authorization: 'other-token' });
  expect(manual.biometricResetVerified()).toBe(true);
  oldRetirement({ ...oldRequest, id: 'retired' });
  expect(manual.biometricResetVerified()).toBe(false);
  const password = 'Synthetic willow apricot grove';
  await expect(manual.resetPasswordWithBiometrics(password, password, true)).rejects.toMatchObject({ code: 'permission' });
  expect(bridge.password).not.toHaveBeenCalled();
  await manual.authenticateBiometricReset('Verify', 'Cancel');
  const [, nextRetirement] = bridge.addListener.mock.lastCall!;
  nextRetirement({ ...oldRequest, id: 'retired' });
  expect(manual.biometricResetVerified()).toBe(true);
  await manual.resetPasswordWithBiometrics(password, password, true);
  expect(bridge.password).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ biometricProof: 'fresh' }));
  expect(manual.biometricResetVerified()).toBe(false);
  expect(remove).toHaveBeenCalledTimes(2);
});

it('releases a native proof arriving after host lock without adopting it for the next generation', async () => {
  const { manual } = setup();
  const nativePrompt = deferred<{ id: string }>();
  const remove = vi.fn(async () => undefined);
  bridge.addListener.mockResolvedValue({ remove });
  bridge.biometricAvailability.mockResolvedValue({ status: 'AVAILABLE' });
  bridge.authenticateBiometricReset.mockReturnValueOnce(nativePrompt.promise);
  bridge.cancelFileOperation.mockResolvedValue(undefined);
  await manual.whenAuthorizationReady();
  await manual.observeBiometricAvailability();
  const promptResult = expect(manual.authenticateBiometricReset('Verify', 'Cancel')).rejects.toMatchObject({ code: 'cancelled' });
  await vi.waitFor(() => expect(bridge.authenticateBiometricReset).toHaveBeenCalledTimes(1));
  manual.setHostAccess(false);
  bridge.bindAuthorization.mockResolvedValueOnce({ authorization: 'native-b' });
  manual.setHostAccess(true);
  await manual.whenAuthorizationReady();
  nativePrompt.resolve({ id: 'late-proof' });
  await promptResult;
  expect(manual.biometricResetVerified()).toBe(false);
  expect(bridge.releaseBiometricProof).toHaveBeenCalledWith({ namespace: 'notes', authorization: 'native-a', id: 'late-proof' });
  expect(remove).toHaveBeenCalledTimes(2);
});

it('refreshes a BUSY biometric observation after the overlapping credential read settles', async () => {
  const { manual } = setup();
  const credential = deferred<{ state: 'configured' }>();
  bridge.addListener.mockResolvedValue({ remove: async () => undefined });
  bridge.passwordState.mockReturnValueOnce(credential.promise);
  bridge.biometricAvailability.mockResolvedValue({ status: 'AVAILABLE' }).mockResolvedValueOnce({ status: 'BUSY' });
  await manual.whenAuthorizationReady();

  const refresh = manual.refreshPasswordState();
  await manual.observeBiometricAvailability();
  expect(manual.biometricAvailability()).toBe('BUSY');
  credential.resolve({ state: 'configured' });
  await refresh;
  await vi.waitFor(() => expect(manual.biometricAvailability()).toBe('AVAILABLE'), { timeout: 350 });
  expect(bridge.biometricAvailability).toHaveBeenCalledTimes(2);
  expect(bridge.addListener).toHaveBeenCalledTimes(1);
});

it('keeps the newer biometric answer when a BUSY reply and old observer event arrive late', async () => {
  const { manual } = setup();
  const slow = deferred<{ status: 'BUSY' }>();
  const requested = deferred<void>();
  const remove = vi.fn(async () => undefined);
  bridge.addListener.mockResolvedValue({ remove });
  bridge.biometricAvailability.mockResolvedValue({ status: 'AVAILABLE' }).mockImplementationOnce(() => {
    requested.resolve();
    return slow.promise;
  });
  bridge.passwordState.mockResolvedValue({ state: 'configured' });
  await manual.whenAuthorizationReady();
  const observation = manual.observeBiometricAvailability();
  await requested.promise;
  const originalEvent = bridge.addListener.mock.calls[0][1];
  const originalOptions = bridge.biometricAvailability.mock.calls[0][0];
  await manual.refreshPasswordState();
  await vi.waitFor(() => expect(manual.biometricAvailability()).toBe('AVAILABLE'));
  slow.resolve({ status: 'BUSY' });
  await observation;
  expect(manual.biometricAvailability()).toBe('AVAILABLE');

  manual.stopBiometricAvailability();
  await manual.observeBiometricAvailability();
  originalEvent({ ...originalOptions, status: 'BUSY' });
  const currentEvent = bridge.addListener.mock.calls[1][1];
  currentEvent({ ...originalOptions, status: 'BUSY' });
  expect(manual.biometricAvailability()).toBe('AVAILABLE');
  await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  expect(bridge.stopBiometricAvailability).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    observationId: originalOptions.observationId,
  }));
});

it('retires pending observation and credential work on authorization changes', async () => {
  const { manual } = setup();
  const slow = deferred<{ status: 'BUSY' }>();
  const credential = deferred<{ state: 'configured' }>();
  const requested = deferred<void>();
  const remove = vi.fn(async () => undefined);
  bridge.addListener.mockResolvedValue({ remove });
  bridge.biometricAvailability.mockResolvedValue({ status: 'DISABLED' }).mockImplementationOnce(() => {
    requested.resolve();
    return slow.promise;
  });
  bridge.passwordState.mockReturnValueOnce(credential.promise);
  await manual.whenAuthorizationReady();
  const refresh = manual.refreshPasswordState();
  const observed = manual.observeBiometricAvailability();
  await requested.promise;
  manual.setHostAccess(false);
  expect(manual.biometricAvailability()).toBe('HIDDEN');
  bridge.bindAuthorization.mockResolvedValueOnce({ authorization: 'native-b' });
  manual.setHostAccess(true);
  await manual.whenAuthorizationReady();
  await manual.observeBiometricAvailability();
  slow.resolve({ status: 'BUSY' });
  credential.resolve({ state: 'configured' });
  await observed;
  await expect(refresh).rejects.toMatchObject({ code: 'permission' });
  expect(manual.biometricAvailability()).toBe('DISABLED');
  expect(bridge.biometricAvailability).toHaveBeenCalledTimes(2);
  expect(remove).toHaveBeenCalledTimes(1);
});

it('ignores a sample behind a native event and prevents duplicate prompt dispatch', async () => {
  const { manual } = setup();
  const slow = deferred<{ status: 'BUSY' }>();
  const requested = deferred<void>();
  const prompt = deferred<{ id: string }>();
  bridge.addListener.mockResolvedValue({ remove: async () => undefined });
  bridge.biometricAvailability.mockImplementationOnce(() => { requested.resolve(); return slow.promise; });
  bridge.authenticateBiometricReset.mockReturnValueOnce(prompt.promise);
  await manual.whenAuthorizationReady();
  const observed = manual.observeBiometricAvailability();
  await requested.promise;
  const event = bridge.addListener.mock.calls[0][1];
  const options = bridge.biometricAvailability.mock.calls[0][0];
  event({ ...options, status: 'AVAILABLE' });
  slow.resolve({ status: 'BUSY' });
  await observed;
  expect(manual.biometricAvailability()).toBe('AVAILABLE');
  const pending = manual.authenticateBiometricReset('Verify', 'Cancel');
  await expect(manual.authenticateBiometricReset('Verify', 'Cancel')).rejects.toMatchObject({ code: 'busy' });
  expect(bridge.authenticateBiometricReset).toHaveBeenCalledTimes(1);
  prompt.resolve({ id: 'synthetic-proof' });
  await pending;
  manual.dismissBiometricReset();
});

it('uses consecutive bounded chunks for preparation and releases the staged source', async () => {
  const { manual, snapshot } = setup({});
  await manual.whenAuthorizationReady();
  snapshot.mockResolvedValue({ bytes: new Blob([new Uint8Array(400_000)]), revision: '1', fingerprint: 'notes' });
  bridge.beginFile.mockResolvedValue({ id: 'source' });
  bridge.appendFile.mockResolvedValue(undefined);
  bridge.prepareFile.mockResolvedValue({ id: 'export', size: 100 });
  await expect(manual.prepare()).resolves.toMatchObject({ id: 'export', size: 100 });
  const chunks = bridge.appendFile.mock.calls.map(([chunk]) => [chunk.offset, atob(chunk.bytes).length]);
  expect(chunks).toEqual([[0, 196608], [196608, 196608], [393216, 6784]]);
  expect(bridge.prepare).not.toHaveBeenCalled();
  expect(bridge.release).toHaveBeenCalledWith({ namespace: 'notes', authorization: 'native-a', id: 'source' });
});

it('retries the exact native selection with its historical password and releases decoded data', async () => {
  const { manual, preview } = setup({});
  await manual.whenAuthorizationReady();
  bridge.pick.mockResolvedValue({ id: 'selection', filename: 'notes.ards', size: 100 });
  bridge.decodeFile.mockRejectedValueOnce({ code: 'MISSING_PASSWORD' }).mockResolvedValueOnce({ id: 'decoded', size: 5 });
  bridge.readFileChunk.mockResolvedValue({ bytes: btoa('notes') });
  bridge.verifyAuthorization.mockResolvedValue(undefined);
  const file = await manual.pickNativeBackup();
  if (!file) throw new Error('Missing selection');
  await expect(manual.preview(file)).rejects.toMatchObject({ code: 'password-required' });
  expect(bridge.release).not.toHaveBeenCalled();
  await expect(manual.retryPreview('original')).resolves.toMatchObject({ summary: 'Notes' });
  expect(bridge.decodeFile).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'selection', password: 'original', authorization: 'native-a' }));
  expect(await preview.mock.calls[0][0].text()).toBe('notes');
  expect(bridge.release.mock.calls.map(([item]) => item.id)).toEqual(['decoded', 'selection']);
});

it('fails closed until a handshake completes and retires a late handshake from an older authorization', async () => {
  const old = deferred<{ authorization: string }>();
  const { manual, snapshot } = setup();
  await manual.whenAuthorizationReady();
  manual.setHostAccess(false);
  bridge.bindAuthorization.mockReturnValueOnce(old.promise);
  manual.setHostAccess(true);
  await expect(manual.prepare()).rejects.toMatchObject({ code: 'permission' });
  expect(snapshot).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(bridge.bindAuthorization).toHaveBeenCalledTimes(2));
  manual.setHostAccess(false);
  bridge.bindAuthorization.mockResolvedValueOnce({ authorization: 'native-c' });
  manual.setHostAccess(true);
  expect(bridge.bindAuthorization).toHaveBeenCalledTimes(2);
  old.resolve({ authorization: 'late-native-b' });
  await manual.whenAuthorizationReady();
  await vi.waitFor(() => expect(bridge.revokeAuthorization).toHaveBeenCalledWith({ namespace: 'notes', authorization: 'late-native-b' }));
  bridge.prepare.mockResolvedValue({ id: 'prepared', size: 5 });
  await manual.prepare();
  expect(bridge.prepare).toHaveBeenCalledWith(expect.objectContaining({ authorization: 'native-c' }));
});

it('distinguishes a transient failure and allows one explicit, shared retry', async () => {
  const { manual } = setup();
  bridge.bindAuthorization.mockRejectedValueOnce(new Error('Bridge transport interrupted'));
  await expect(manual.whenAuthorizationReady()).rejects.toMatchObject({ code: 'permission' });
  expect(manual.authorizationStatus()).toBe('failed');
  const retry = deferred<{ authorization: string }>();
  bridge.bindAuthorization.mockReturnValueOnce(retry.promise);
  const first = manual.retryNativeAuthorization();
  const second = manual.retryNativeAuthorization();
  expect(manual.authorizationStatus()).toBe('checking');
  await vi.waitFor(() => expect(bridge.bindAuthorization).toHaveBeenCalledTimes(2));
  retry.resolve({ authorization: 'recovered' });
  await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
  expect(manual.authorizationStatus()).toBe('ready');
});

it('distinguishes native denial and never adopts a retry that returns after lock', async () => {
  const { manual, snapshot } = setup();
  bridge.bindAuthorization.mockRejectedValueOnce({ code: 'PERMISSION' });
  await expect(manual.whenAuthorizationReady()).rejects.toMatchObject({ code: 'permission' });
  expect(manual.authorizationStatus()).toBe('denied');
  expect(bridge.bindAuthorization).toHaveBeenCalledTimes(1);
  const pending = deferred<{ authorization: string }>();
  bridge.bindAuthorization.mockReturnValueOnce(pending.promise);
  const retry = manual.retryNativeAuthorization();
  await vi.waitFor(() => expect(bridge.bindAuthorization).toHaveBeenCalledTimes(2));
  manual.setHostAccess(false);
  pending.resolve({ authorization: 'retired-retry' });
  await expect(retry).resolves.toBe(false);
  expect(manual.authorizationStatus()).toBe('locked');
  expect(bridge.revokeAuthorization).toHaveBeenCalledWith({ namespace: 'notes', authorization: 'retired-retry' });
  await expect(manual.prepare()).rejects.toMatchObject({ code: 'permission' });
  expect(snapshot).not.toHaveBeenCalled();
});

it('drops a delayed snapshot after lock and unlock without borrowing the new native authorization', async () => {
  const { manual, snapshot } = setup();
  await manual.whenAuthorizationReady();
  const pending = deferred<{ bytes: Blob; revision: string; fingerprint: string }>();
  snapshot.mockReturnValueOnce(pending.promise);
  const preparing = manual.prepare();
  manual.setHostAccess(false);
  bridge.bindAuthorization.mockResolvedValueOnce({ authorization: 'native-new' });
  manual.setHostAccess(true);
  await manual.whenAuthorizationReady();
  pending.resolve({ bytes: new Blob(['old']), revision: '1', fingerprint: 'old' });
  await expect(preparing).rejects.toMatchObject({ code: 'cancelled' });
  expect(bridge.prepare).not.toHaveBeenCalled();
});

it('acknowledges save cancellation only from the native owner and preserves a committed outcome', async () => {
  const { manual } = setup();
  await manual.whenAuthorizationReady();
  bridge.prepare.mockResolvedValue({ id: 'prepared', size: 5 });
  const prepared = await manual.prepare();
  const listeners = new Set<(event: { requestId: string; stage: 'selected' | 'writing' }) => void>();
  bridge.addListener.mockImplementation(async (_event, listener) => {
    listeners.add(listener);
    return { remove: async () => listeners.delete(listener) };
  });
  const first = deferred<{ delivery: 'cancelled' }>();
  bridge.save.mockReturnValueOnce(first.promise);
  const waiting = manual.save(prepared.id);
  await vi.waitFor(() => expect(bridge.save).toHaveBeenCalledTimes(1));
  const waitingId = manual.operation()!.id;
  bridge.cancelDocument.mockResolvedValueOnce({ accepted: true });
  await expect(manual.cancelOperation(waitingId)).resolves.toBe(true);
  expect(bridge.cancelDocument).toHaveBeenCalledWith({ namespace: 'notes', authorization: 'native-a', requestId: waitingId });
  first.resolve({ delivery: 'cancelled' });
  await expect(waiting).resolves.toBe('cancelled');

  const second = deferred<{ delivery: 'saved' }>();
  bridge.save.mockReturnValueOnce(second.promise);
  const saving = manual.save(prepared.id);
  await vi.waitFor(() => expect(bridge.save).toHaveBeenCalledTimes(2));
  const requestId = manual.operation()!.id;
  listeners.forEach(listener => listener({ requestId: waitingId, stage: 'writing' }));
  expect(manual.operation()?.canCancel).toBe(true);
  listeners.forEach(listener => listener({ requestId, stage: 'selected' }));
  bridge.cancelDocument.mockResolvedValueOnce({ accepted: false });
  await expect(manual.cancelOperation(requestId)).resolves.toBe(false);
  listeners.forEach(listener => listener({ requestId, stage: 'writing' }));
  await expect(manual.cancelOperation(requestId)).resolves.toBe(false);
  manual.setHostAccess(false);
  second.resolve({ delivery: 'saved' });
  await expect(saving).resolves.toBe('saved');
  await expect(manual.cancelOperation(requestId)).resolves.toBe(false);
  expect(manual.saveProgress()).toBeNull();
  expect(listeners.size).toBe(0);
});

it('handles an accepted post-selection cancellation and retries a provider write failure', async () => {
  const { manual } = setup();
  await manual.whenAuthorizationReady();
  bridge.prepare.mockResolvedValue({ id: 'prepared', size: 5 });
  const prepared = await manual.prepare();
  let emit!: (event: { requestId: string; stage: 'selected' }) => void;
  bridge.addListener.mockImplementation(async (_event, listener) => {
    emit = listener;
    return { remove: async () => undefined };
  });
  const outcome = deferred<never>();
  bridge.save.mockReturnValueOnce(outcome.promise);
  const selected = manual.save(prepared.id);
  const settled = expect(selected).rejects.toMatchObject({ code: 'cancelled' });
  await vi.waitFor(() => expect(bridge.save).toHaveBeenCalledTimes(1));
  const requestId = manual.operation()!.id;
  emit({ requestId, stage: 'selected' });
  bridge.cancelDocument.mockImplementationOnce(async () => {
    outcome.reject({ code: 'CANCELLED' });
    return { accepted: true };
  });
  await expect(manual.cancelOperation(requestId)).resolves.toBe(true);
  await settled;
  expect(manual.saveProgress()?.stage).toBe('cancelled');

  bridge.save.mockRejectedValueOnce({ code: 'STORAGE' });
  await expect(manual.save(prepared.id)).rejects.toMatchObject({ code: 'storage' });
  expect(manual.saveProgress()?.stage).toBe('failed');
  expect(manual.prepared()).toBe(prepared);
  bridge.save.mockResolvedValueOnce({ delivery: 'saved' });
  await expect(manual.save(prepared.id)).resolves.toBe('saved');
});
