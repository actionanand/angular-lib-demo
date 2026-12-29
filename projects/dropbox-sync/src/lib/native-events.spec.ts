/// <reference types="node" />
import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DropboxSyncService, provideDropboxSync } from '@ng-ar/dropbox-sync/headless';
import { DropboxSyncPanel } from './settings-panel';

const bridge = {
  state: vi.fn(), cachedState: vi.fn(), command: vi.fn(), password: vi.fn(), bridgePrivacy: vi.fn(),
  addListener: vi.fn(), remove: vi.fn(), connect: vi.fn(), cancel: vi.fn(),
  disconnect: vi.fn(), schedule: vi.fn(),
  backup: vi.fn(), cancelReview: vi.fn(),
  operationAction: vi.fn(), notifications: vi.fn(),
  events: new Map<string, (event: unknown) => void>(),
};

afterEach(() => vi.restoreAllMocks());

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
  vi.spyOn(Capacitor, 'registerPlugin').mockReturnValue(bridge);
  bridge.events.clear();
  bridge.addListener.mockImplementation(async (name: string, listener: (event: unknown) => void) => {
    bridge.events.set(name, listener);
    return { remove: bridge.remove };
  });
  bridge.remove.mockResolvedValue(undefined);
  bridge.connect.mockResolvedValue(undefined);
  bridge.disconnect.mockResolvedValue(undefined);
  bridge.schedule.mockResolvedValue(undefined);
  bridge.cancel.mockResolvedValue(undefined);
  bridge.cancelReview.mockResolvedValue(undefined);
  bridge.backup.mockResolvedValue({ decision: 'CURRENT', uploaded: null, cleanupWarning: null });
  bridge.operationAction.mockResolvedValue({ accepted: true });
  bridge.notifications.mockResolvedValue({ managed: false, available: true, granted: true, canRequest: false });
  bridge.cachedState.mockResolvedValue(undefined);
  bridge.bridgePrivacy.mockResolvedValue({ private: true });
  configureNativeFixture();
});

function configureNativeFixture(strict = () => false) {
  TestBed.configureTestingModule({ providers: provideDropboxSync({
    appName: 'Native events', namespace: 'fixture', directory: '/test', prefix: 'Test',
    showAndroidRetentionSettings: true,
    passwordProtection: true,
    get requireEncryptedRestore() { return strict(); },
    adapter: {
      async snapshot() { throw new Error('unused'); },
      async preview() { throw new Error('unused'); },
      async applyRestore() { throw new Error('unused'); },
    },
  }) });
}

it('refreshes automatically after authorization and ignores a different namespace', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce({ account: null, backups: [], lastVerified: null });
  await sync.connect();
  bridge.events.get('authorization')?.({ namespace: 'different' });
  expect(bridge.state).toHaveBeenCalledTimes(1);
  bridge.state.mockResolvedValueOnce({ account: { id: 'session-generation', name: 'Fixture' }, backups: [], lastVerified: null });
  bridge.events.get('authorization')?.({ namespace: 'fixture' });
  await vi.waitFor(() => expect(sync.account()?.id).toBe('session-generation'));

  bridge.state.mockResolvedValueOnce({ account: null, backups: [], lastVerified: null });
  bridge.events.get('authorization')?.({ namespace: 'fixture', code: 'AUTHORIZATION_CANCELLED' });
  expect(sync.account()).toBeNull();
  await vi.waitFor(() => expect(sync.error()).toBe('authorization-cancelled'));
  TestBed.resetTestingModule();
  expect(bridge.remove).toHaveBeenCalledTimes(4);
});

const account = { id: 'generation', name: 'Fixture' };
const backup = { id: 'f', revision: '1', path: '/test/Test.ards', size: 12, contentHash: 'example',
  modifiedAt: '2026-12-13T09:00:00Z' };
const connected = { account, backups: [backup], lastVerified: null, passwordResetEnabled: true };

it('clears the Dropbox verification indicator when native retires the proof and permits a fresh prompt', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValue(connected);
  await sync.refresh();
  const promptReply = deferred();
  let prompts = 0;
  bridge.command.mockImplementation(async ({ action }) => {
    if (action === 'reviewReset') return { ticket: 'review', accountName: 'Fixture', files: [], pending: false, biometric: 'AVAILABLE' };
    if (action === 'biometricResetAvailability') return { status: 'AVAILABLE' };
    if (action === 'validatePassword') return { rules: ['length'], failures: [], minimumLength: 12, maximumLength: 1024 };
    if (action === 'authenticateReset') {
      prompts++;
      if (prompts === 2) await promptReply.promise;
      return { id: `proof-${prompts}` };
    }
    return undefined;
  });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  await fixture.whenStable();
  const panel = fixture.componentInstance;
  await panel.reviewPasswordReset();
  await vi.waitFor(() => expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ action: 'biometricResetAvailability' })));
  panel.setNewPassword('Test violet meadow backup');
  panel.confirmation.set('Test violet meadow backup');
  await vi.waitFor(() => expect(panel.canConfirm()).toBe(true));
  await panel.authenticateReset();
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement;
  expect(host.textContent).toContain('Verified. Review the files');
  const prompt = bridge.command.mock.calls.find(([call]) => call.action === 'authenticateReset')![0];
  const firstRetirement = bridge.events.get('dropboxBiometricProofRetired');
  firstRetirement?.({ ...prompt, id: 'proof-1', sessionId: 'other-session' });
  expect(panel.resetBiometricProof()).toBe('proof-1');
  firstRetirement?.({ ...prompt, id: 'proof-1' });
  await fixture.whenStable();
  expect(host.textContent).not.toContain('Verified. Review the files');
  expect(panel.canConfirm()).toBe(false);
  await panel.positiveAction();
  expect(bridge.command.mock.calls.some(([call]) => call.action === 'confirmReset')).toBe(false);

  const second = panel.authenticateReset();
  await vi.waitFor(() => expect(prompts).toBe(2));
  await panel.authenticateReset();
  expect(prompts).toBe(2);
  const secondRequest = bridge.command.mock.calls.filter(([call]) => call.action === 'authenticateReset')[1][0];
  bridge.events.get('dropboxBiometricProofRetired')?.({ ...secondRequest, id: 'proof-2' });
  promptReply.resolve();
  await second;
  expect(panel.resetBiometricProof()).toBeUndefined();
  await panel.authenticateReset();
  firstRetirement?.({ ...prompt, id: 'proof-1' });
  bridge.events.get('dropboxBiometricProofRetired')?.({ ...prompt, id: 'proof-1' });
  expect(panel.resetBiometricProof()).toBe('proof-3');
  expect(panel.canConfirm()).toBe(true);
  await panel.positiveAction();
  expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ action: 'confirmReset', biometricProof: 'proof-3', consent: true }));
});

it('accepts a newer biometric event and discards replies and events from a closed reset review', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const owner = new AbortController();
  const update = vi.fn();
  const dispatched = deferred();
  const response = deferred();
  bridge.command.mockImplementationOnce(async () => {
    dispatched.resolve();
    await response.promise;
    return { status: 'BUSY' };
  }).mockResolvedValue(undefined);

  const pending = sync.observeAndroidBiometricReset('first-review', update, owner.signal);
  await dispatched.promise;
  const first = bridge.command.mock.calls[0][0];
  const oldEvent = bridge.events.get('dropboxBiometricAvailability');
  oldEvent?.({ ...first, status: 'BUSY' });
  oldEvent?.({ ...first, status: 'AVAILABLE' });
  response.resolve();
  await pending;
  expect(update.mock.calls).toEqual([['BUSY'], ['AVAILABLE']]);

  owner.abort();
  const replacement = new AbortController();
  const nextUpdate = vi.fn();
  bridge.command.mockResolvedValueOnce({ status: 'DISABLED' });
  await sync.observeAndroidBiometricReset('new-review', nextUpdate, replacement.signal);
  oldEvent?.({ ...first, status: 'AVAILABLE' });
  bridge.events.get('dropboxBiometricAvailability')?.({ ...first, status: 'AVAILABLE' });
  expect(update).toHaveBeenCalledTimes(2);
  expect(nextUpdate.mock.calls).toEqual([['DISABLED']]);
  expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({
    action: 'stopBiometricResetAvailability', ticket: 'first-review', observationId: first.observationId,
  }));
  expect(bridge.remove).toHaveBeenCalledTimes(1);
  replacement.abort();
});

it.each(['close', 'switch account', 'destroy'])('releases a late Dropbox prompt after %s', async reason => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValue(connected);
  await sync.refresh();
  const reply = deferred();
  bridge.command.mockImplementation(async ({ action }) => {
    if (action === 'reviewReset') return { ticket: 'old-review', accountName: 'Fixture', files: [], pending: false, biometric: 'AVAILABLE' };
    if (action === 'biometricResetAvailability') return { status: 'AVAILABLE' };
    if (action === 'authenticateReset') { await reply.promise; return { id: 'late-proof' }; }
    return undefined;
  });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  await fixture.whenStable();
  const panel = fixture.componentInstance;
  await panel.reviewPasswordReset();
  const pending = panel.authenticateReset();
  await vi.waitFor(() => expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ action: 'authenticateReset' })));
  const [request] = bridge.command.mock.calls.find(([call]) => call.action === 'authenticateReset')!;
  if (reason === 'destroy') fixture.destroy();
  else if (reason === 'switch account') {
    bridge.state.mockResolvedValue({ ...connected, account: { id: 'new-session', name: 'New fixture' } });
    await sync.refresh();
    await fixture.whenStable();
  } else panel.dismiss();
  reply.resolve();
  await pending;
  expect(panel.resetBiometricProof()).toBeUndefined();
  expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ action: 'releaseResetBiometric',
    requestId: request.requestId, sessionId: account.id }));
  expect(bridge.remove).toHaveBeenCalledTimes(2);
});

it('completes an explicit reconnect when queued state and authorization events arrive', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const next = { ...connected, account: { id: 'reauthorized', name: 'Fixture' } };
  bridge.state.mockResolvedValueOnce(next).mockResolvedValueOnce(next);
  bridge.connect.mockImplementationOnce(async () => {
    bridge.events.get('syncState')?.({ namespace: 'fixture', sessionId: account.id, state: connected });
    bridge.events.get('authorization')?.({ namespace: 'fixture' });
  });

  await expect(sync.connect()).resolves.toBeUndefined();
  expect(sync.account()).toEqual(next.account);
  expect(bridge.state).toHaveBeenCalledTimes(2);
  await expect(sync.refresh()).resolves.toBeUndefined();
  expect(sync.error()).toBeNull();
});

it('re-reads native state within connect if authorization finishes during the first read', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockImplementationOnce(async () => {
    bridge.events.get('authorization')?.({ namespace: 'fixture' });
    return { ...connected, account: null };
  }).mockResolvedValueOnce(connected);

  await sync.connect();
  expect(sync.account()).toEqual(account);
  expect(bridge.state).toHaveBeenCalledTimes(2);
});

it('does not cancel a preview when reconnect already adopted the generation in a late authorization event', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.connect();
  const dispatched = deferred();
  const release = deferred();
  bridge.command.mockImplementationOnce(async () => {
    dispatched.resolve();
    await release.promise;
    return { ticket: 'new-review', file: backup, canReplace: true, summary: 'Restore after reconnect' };
  });
  const preview = sync.previewRestore(backup);
  await dispatched.promise;
  bridge.events.get('authorization')?.({ namespace: 'fixture', sessionId: account.id });
  release.resolve();
  await expect(preview).resolves.toBeUndefined();
  expect(sync.restoreReview()?.summary).toBe('Restore after reconnect');
  expect(bridge.state).toHaveBeenCalledTimes(1);
});

it('stops a permissive native preview if policy tightens during bridge privacy verification', async () => {
  let strict = false;
  configureNativeFixture(() => strict);
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const started = deferred();
  const release = deferred();
  bridge.bridgePrivacy.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    return { private: true };
  });

  const pending = sync.previewRestore(backup, 'fixture phrase');
  await started.promise;
  strict = true;
  release.resolve();

  await expect(pending).rejects.toMatchObject({ code: 'configuration' });
  expect(bridge.command).not.toHaveBeenCalled();
  expect(sync.restoreReview()).toBeNull();
});

it.each(['create', 'rotate', 'confirmReset', 'unlockHead'] as const)('stops %s at delayed privacy verification', async action => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const started = deferred();
  const release = deferred();
  bridge.bridgePrivacy.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    return { private: true };
  });
  const owner = new AbortController();
  const password = 'Synthetic!Password7';
  const operation = action === 'create' ? sync.setAndroidBackupPassword('create', password, password, owner.signal)
    : action === 'rotate' ? sync.rotatePassword(password, password, password, owner.signal)
    : action === 'confirmReset' ? sync.androidAction('confirmReset', { ticket: 'test', consent: true, password }, owner.signal)
    : sync.androidAction('unlockHead', { fileId: backup.id, revision: backup.revision, contentHash: backup.contentHash, password }, owner.signal);
  const result = expect(operation).rejects.toMatchObject({ code: 'cancelled' });
  await started.promise;
  owner.abort();
  release.resolve();
  await result;
  expect(bridge.password).not.toHaveBeenCalled();
  expect(bridge.command).not.toHaveBeenCalled();
  expect(bridge.cancel).not.toHaveBeenCalled();
  expect(bridge.cancelReview).not.toHaveBeenCalled();
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

it('detaches the unlock owner and allows cancellation only for the exact native operation', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const started = deferred();
  const release = deferred();
  bridge.command.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    throw { code: 'CANCELLED' };
  });
  const owner = new AbortController();
  const result = expect(sync.androidAction('unlockHead', {
    fileId: backup.id, revision: backup.revision, contentHash: backup.contentHash, password: 'synthetic',
  }, owner.signal)).rejects.toMatchObject({ code: 'cancelled' });
  await started.promise;
  expect(sync.nativeOperationSubmitted()).toBe(false);
  bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId: account.id, operation: running, restoreOperationIds: [] });
  owner.abort();
  expect(bridge.operationAction).not.toHaveBeenCalled();
  expect(await sync.cancelOperation('stale')).toBe(false);
  expect(await sync.cancelOperation(running.id)).toBe(true);
  expect(bridge.operationAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    sessionId: account.id, operationId: running.id, action: 'cancel',
  }));
  release.resolve();
  await result;
  expect(bridge.cancel).not.toHaveBeenCalled();
});

const running = { platform: 'android', id: 'operation-a', type: 'FORCED_BACKUP', status: 'RUNNING',
  stage: 'UPLOADING', active: true, canCancel: true, background: true, minimized: false, bytes: 2, total: 8 } as const;

it('dismisses the exact late preview when the waiter leaves before it learns a native ID', async () => {
  bridge.state.mockResolvedValueOnce(connected);
  const sync = TestBed.inject(DropboxSyncService);
  await sync.refresh();
  const dispatched = deferred();
  const release = deferred();
  bridge.command.mockImplementationOnce(async () => {
    dispatched.resolve();
    await release.promise;
    return { ticket: 'late-review', file: backup, canReplace: true, summary: 'Discarded' };
  }).mockResolvedValueOnce(undefined);
  const owner = new AbortController();
  const finished = expect(sync.previewRestore(backup, undefined, true, owner.signal)).rejects.toMatchObject({ code: 'cancelled' });
  await dispatched.promise;
  owner.abort();
  bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId: account.id, operation: running, restoreOperationIds: [] });
  release.resolve();
  await finished;
  expect(bridge.operationAction).not.toHaveBeenCalled();
  expect(bridge.command).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'dismiss', ticket: 'late-review' }));
  expect(sync.restoreReview()).toBeNull();
});

it('reads a reattached restore result only on explicit acknowledgement for the current session', async () => {
  const completed = { ...running, type: 'RESTORE', status: 'COMPLETED', active: false, canCancel: false };
  bridge.state.mockResolvedValueOnce({ ...connected, operation: completed, restoreOperationIds: [completed.id] });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  const host: HTMLElement = fixture.nativeElement;
  await vi.waitFor(() => expect(host.textContent).toContain('Restore applied'));
  expect(bridge.operationAction).not.toHaveBeenCalled();
  await expect(panel.sync.consumeNativeRestoreReport('older')).resolves.toBeUndefined();
  bridge.operationAction.mockResolvedValueOnce({ changed: true, summary: 'Verified restored data', localChangesPending: false });
  await panel.readRestoreReport(completed.id);
  expect(bridge.operationAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    action: 'consumeRestore', sessionId: account.id, operationId: completed.id,
  }));
  await vi.waitFor(() => expect(host.textContent).toContain('Verified restored data'));
  await expect(panel.sync.consumeNativeRestoreReport(completed.id)).resolves.toBeUndefined();
});

it('reattaches to minimized native work and ignores stale operation events', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce({ ...connected, operation: { ...running, minimized: true } });
  await sync.refresh();
  expect(sync.activeOperation()?.id).toBe(running.id);
  expect(sync.activeOperation()?.minimized).toBe(true);
  bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId: 'old', operation: null });
  expect(sync.activeOperation()?.id).toBe(running.id);
  await expect(sync.syncNow()).rejects.toMatchObject({ code: 'busy' });
  expect(bridge.backup).not.toHaveBeenCalled();
  bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId: account.id,
    operation: { ...running, canCancel: false }, restoreOperationIds: [] });
  expect(await sync.cancelOperation(running.id)).toBe(false);
  expect(bridge.operationAction).not.toHaveBeenCalled();
});

it('renders actual native progress and closes the popup when native minimizes it', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, operation: running });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const host: HTMLElement = fixture.nativeElement;
  await vi.waitFor(() => expect(host.querySelector('dialog[open] progress')?.getAttribute('value')).toBe('25'));
  const sessionId = account.id;
  bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId,
    operation: { ...running, minimized: true, bytes: 3 }, restoreOperationIds: [] });
  await vi.waitFor(() => expect(host.querySelector('dialog[open]')).toBeNull());
  [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Show progress')!.click();
  await vi.waitFor(() => expect(bridge.operationAction).toHaveBeenCalledWith(expect.objectContaining({
    operationId: running.id, action: 'minimize', minimized: false,
  })));
});

it.each([
  { screen: 'setup', type: 'PASSWORD_SETUP', run: (sync: DropboxSyncService) => sync.setAndroidBackupPassword('create', 'test', 'test') },
  { screen: 'unlock', type: 'PASSWORD_SETUP', run: (sync: DropboxSyncService) => sync.androidAction('unlockHead', {
    fileId: backup.id, revision: backup.revision, contentHash: backup.contentHash, password: 'test',
  }) },
  { screen: 'rotation', type: 'PASSWORD_ROTATION', run: (sync: DropboxSyncService) => sync.rotatePassword('old', 'next', 'next') },
  { screen: 'reset', type: 'PASSWORD_RESET', run: (sync: DropboxSyncService) => sync.androidAction('confirmReset', {
    ticket: 'reset', consent: true,
  }) },
  { screen: 'conflict', type: 'KEEP_LOCAL', run: (sync: DropboxSyncService) => sync.androidAction('keepLocal', {
    ticket: 'conflict', consent: true,
  }) },
  { screen: 'restore', type: 'RESTORE', run: (sync: DropboxSyncService) => sync.androidAction('restore', {
    ticket: 'restore', consent: true, mode: 'replace',
  }) },
] as const)('transitions the submitted $screen dialog to progress and minimizes without cancelling', async ({ screen, type, run }) => {
  bridge.state.mockResolvedValueOnce(connected);
  bridge.notifications.mockResolvedValueOnce({ managed: true, available: false, granted: false, canRequest: false });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  const host: HTMLElement = fixture.nativeElement;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  panel.openDialog(screen);
  expect(panel.dialogVisible()).toBe(true);
  const release = deferred();
  const submitted = deferred();
  const command = async () => { submitted.resolve(); await release.promise; };
  if (screen === 'setup' || screen === 'rotation') bridge.password.mockImplementationOnce(command);
  else bridge.command.mockImplementationOnce(command);
  const action = run(panel.sync);
  await submitted.promise;
  const operation = { ...running, type };
  const emit = (minimized: boolean) => bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId: account.id,
    operation: { ...operation, minimized }, restoreOperationIds: [] });
  emit(false);
  await vi.waitFor(() => expect(host.querySelector('dialog[open] progress')).not.toBeNull());
  expect(panel.dialogVisible()).toBe(false);
  emit(true);
  await vi.waitFor(() => expect(host.querySelector('dialog[open]')).toBeNull());
  await vi.waitFor(() => expect(panel.offerNotificationPermission()).toBe(true));
  expect(bridge.notifications).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ action: 'status' }));
  expect(bridge.operationAction).not.toHaveBeenCalled();
  release.resolve();
  await action;
});

it('shows optional notification settings and only requests from a user action', async () => {
  bridge.state.mockResolvedValueOnce(connected);
  bridge.notifications.mockResolvedValueOnce({ managed: true, available: false, granted: false, canRequest: true });
  bridge.notifications.mockResolvedValueOnce({ managed: true, available: true, granted: true, canRequest: false });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  await vi.waitFor(() => expect(fixture.componentInstance.sync.account()).toEqual(account));
  fixture.componentInstance.openDialog('settings');
  const host: HTMLElement = fixture.nativeElement;
  await vi.waitFor(() => expect(host.textContent).toContain('Allow notifications'));
  expect(bridge.notifications).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ action: 'status' }));
  const button = [...host.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Allow notifications');
  expect(button).toBeDefined();
  button!.click();
  await vi.waitFor(() => expect(host.textContent).toContain('Notifications are available'));
  expect(bridge.notifications).toHaveBeenCalledTimes(2);
});

it('recovers an unverified connection without starting a backup', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, account: null, connectionStatus: 'UNVERIFIED', networkEligible: false });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  await vi.waitFor(() => expect(fixture.componentInstance.sync.connectionStatus()).toBe('UNVERIFIED'));
  const host: HTMLElement = fixture.nativeElement;
  expect(host.textContent).toContain('Waiting for verification');
  bridge.events.get('syncState')?.({ namespace: 'fixture', sessionId: account.id,
    state: { ...connected, connectionStatus: 'VERIFIED', networkEligible: true } });
  await vi.waitFor(() => expect(fixture.componentInstance.sync.account()).toEqual(account));
  expect(bridge.backup).not.toHaveBeenCalled();
});

it.each(['review', 'unlock', 'empty'] as const)('waits for loaded recovery history before one discovery (%s)', async kind => {
  const unverified = { ...connected, account: null, backups: [], historyStale: true,
    connectionStatus: 'UNVERIFIED', networkEligible: false };
  bridge.state.mockResolvedValueOnce(unverified);
  if (kind !== 'empty') bridge.command.mockResolvedValueOnce({ kind, file: backup });
  if (kind === 'review') bridge.command.mockResolvedValueOnce({ ticket: 'review-id', file: backup, summary: 'Restore review', canReplace: true });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const sync = fixture.componentInstance.sync;
  await vi.waitFor(() => expect(sync.connectionStatus()).toBe('UNVERIFIED'));
  const emit = (state: object) => bridge.events.get('syncState')?.({ namespace: 'fixture', sessionId: account.id, state });
  const pending = { ...connected, backups: [], connectionStatus: 'VERIFIED', networkEligible: true,
    historyStale: true, passwordStatus: 'READY', restoreEnabled: true };
  emit(pending);
  emit({ ...pending, networkEligible: false });
  await vi.waitFor(() => expect(sync.networkEligible()).toBe(false));
  emit(pending);
  await fixture.whenStable();
  expect(sync.account()).toEqual(account);
  expect(sync.historyStale()).toBe(true);
  expect(bridge.command).not.toHaveBeenCalled();
  const loaded = { ...connected, backups: kind === 'empty' ? [] : [backup], historyStale: false, restoreEnabled: true };
  emit(loaded);
  emit(loaded);
  await vi.waitFor(() => expect(sync.historyStale()).toBe(false));
  if (kind === 'review') await vi.waitFor(() => expect(sync.restoreReview()?.summary).toBe('Restore review'));
  if (kind === 'unlock') await vi.waitFor(() => expect(fixture.componentInstance.screen()).toBe('unlock'));
  await fixture.whenStable();
  expect(bridge.command.mock.calls.filter(([call]) => call.action === 'discoverOffer')).toHaveLength(kind === 'empty' ? 0 : 1);
  expect(bridge.state).toHaveBeenCalledTimes(1);
  expect(bridge.backup).not.toHaveBeenCalled();
});

it.each(['replacement', 'host lock'] as const)('ignores late history after %s during the first listing', async change => {
  const sync = TestBed.inject(DropboxSyncService);
  const pending = { ...connected, backups: [], historyStale: true };
  bridge.state.mockResolvedValueOnce(pending);
  await sync.refresh();
  const replacement = { id: 'new-history-session', name: 'Replacement' };
  const emit = (sessionId: string, state: object) => bridge.events.get('syncState')?.({ namespace: 'fixture', sessionId, state });
  if (change === 'replacement') {
    bridge.state.mockResolvedValueOnce({ ...pending, account: replacement });
    bridge.events.get('authorization')?.({ namespace: 'fixture', sessionId: replacement.id });
    await vi.waitFor(() => expect(sync.account()).toEqual(replacement));
  } else {
    sync.setHostAccess(false);
  }
  // The bridge fences unverified snapshots before delivery. A tagged old response cannot
  // replace a live new account, and host lock also rejects events while no account is present.
  emit(account.id, { ...connected, historyStale: false });
  expect(sync.account()).toEqual(change === 'replacement' ? replacement : null);
  expect(sync.history()).toEqual([]);
  expect(bridge.backup).not.toHaveBeenCalled();
});

it.each(['connected', 'metered', 'unmetered', 'wifi'] as const)('saves %s while the current wifi policy is ineligible', async network => {
  const initial = { frequency: 'manual', time: '03:00', weekday: 7, network: 'wifi' } as const;
  bridge.state.mockResolvedValueOnce({ ...connected, account: null, connectionStatus: 'UNVERIFIED',
    networkEligible: false, historyStale: true, schedule: initial });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.connectionStatus()).toBe('UNVERIFIED'));
  panel.openDialog('settings');
  panel.setNetwork(network);
  expect(panel.canConfirm()).toBe(true);
  await panel.positiveAction();
  expect(bridge.schedule).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ network, sessionId: undefined }));
  expect(panel.sync.schedule().network).toBe(network);
  expect(bridge.backup).not.toHaveBeenCalled();
});

it('allows authorized offline disconnect without exposing a verified account', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, account: null, connectionStatus: 'UNVERIFIED', networkEligible: false });
  const sync = TestBed.inject(DropboxSyncService);
  await sync.refresh();
  await sync.disconnect();
  expect(bridge.disconnect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sessionId: undefined }));
  expect(sync.account()).toBeNull();
  sync.setHostAccess(false);
  await expect(sync.disconnect()).rejects.toMatchObject({ code: 'disconnected' });
  expect(bridge.disconnect).toHaveBeenCalledTimes(1);
});

it('blocks cloud actions only while a waiting retry retains ownership and allows local policy changes', async () => {
  const waiting = { ...running, type: 'SCHEDULED_BACKUP', status: 'WAITING_FOR_NETWORK', active: false };
  bridge.state.mockResolvedValueOnce({ ...connected, operation: waiting });
  const sync = TestBed.inject(DropboxSyncService);
  await sync.refresh();
  expect(sync.busy()).toBe(true);
  expect(sync.localSettingsAvailable()).toBe(true);
  await expect(sync.syncNow()).rejects.toMatchObject({ code: 'busy' });
  await expect(sync.previewRestore(backup)).rejects.toMatchObject({ code: 'busy' });
  await expect(sync.rotatePassword('previous', 'next', 'next')).rejects.toMatchObject({ code: 'busy' });
  expect(await sync.cancelOperation(waiting.id)).toBe(true);
  await sync.setAndroidSchedule({ frequency: 'off', time: '03:00', weekday: 7, network: 'connected' });
  bridge.events.get('operationState')?.({ namespace: 'fixture', sessionId: account.id,
    operation: { ...waiting, canCancel: false }, restoreOperationIds: [] });
  expect(sync.busy()).toBe(false);
  expect(await sync.cancelOperation(waiting.id)).toBe(false);
});

it.each(['switch', 'lock'] as const)('rejects a stale password command during a host %s', async change => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const started = deferred();
  const release = deferred();
  bridge.bridgePrivacy.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    return { private: true };
  });
  const result = expect(sync.rotatePassword('before', 'after', 'after'))
    .rejects.toMatchObject({ code: 'cancelled' });
  await started.promise;
  if (change === 'switch') {
    const next = { id: 'next-generation', name: 'Next' };
    bridge.state.mockResolvedValueOnce({ ...connected, account: next });
    bridge.events.get('authorization')?.({ namespace: 'fixture' });
  } else {
    sync.setHostAccess(false);
  }
  release.resolve();
  await result;
  expect(bridge.password).not.toHaveBeenCalled();
  expect(bridge.cancel).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(sync.account()?.id).toBe(change === 'switch' ? 'next-generation' : undefined));
});

it('drops an in-flight password-policy request before dispatch on host lock', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const started = deferred();
  const release = deferred();
  bridge.bridgePrivacy.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    return { private: true };
  });
  const result = expect(sync.validateAndroidBackupPassword('synthetic')).rejects.toMatchObject({ name: 'AbortError' });
  await started.promise;
  sync.setHostAccess(false);
  release.resolve();
  await result;
  expect(bridge.command).not.toHaveBeenCalled();
});

it.each([true, false])('preserves the response after a submitted reset even when its owner leaves (success=%s)', async success => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  const started = deferred();
  const release = deferred();
  bridge.command.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    if (!success) throw { code: 'NETWORK' };
    return { recovery: null };
  });
  const owner = new AbortController();
  const request = sync.androidAction('confirmReset', { ticket: 'test', consent: true, password: 'new' }, owner.signal);
  const result = success ? expect(request).resolves.toEqual({ recovery: null })
    : expect(request).rejects.toMatchObject({ code: 'network' });
  await started.promise;
  expect(sync.nativeOperationSubmitted()).toBe(true);
  owner.abort();
  sync.setHostAccess(false);
  release.resolve();
  await result;
  expect(sync.nativeOperationSubmitted()).toBe(false);
  expect(bridge.cancel).not.toHaveBeenCalled();
  expect(bridge.cancelReview).not.toHaveBeenCalled();
  expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ sessionId: account.id, action: 'confirmReset' }));
});

it('tracks a submitted operation in the Angular modal and disables cancellation until the result', async () => {
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  bridge.state.mockResolvedValueOnce(connected);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  panel.openDialog('resume');
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement;
  const dialog = host.querySelector('dialog')!;
  const started = deferred();
  const release = deferred();
  bridge.command.mockImplementationOnce(async () => {
    started.resolve();
    await release.promise;
    return { recovery: null };
  });
  dialog.querySelector<HTMLButtonElement>('button.primary')!.click();
  await started.promise;
  await vi.waitFor(() => expect(dialog.querySelector('[role=status]')?.textContent).toContain('may continue'));
  const cancel = [...dialog.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Cancel');
  expect(cancel?.disabled).toBe(true);
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  expect(dialog.open).toBe(true);
  release.resolve();
  await vi.waitFor(() => expect(dialog.open).toBe(false));
  expect(bridge.cancel).not.toHaveBeenCalled();
});

it('leaves synchronized native state closed after service recreation but allows manual comparison', async () => {
  const state = { ...connected, restoreEnabled: true };
  const first = TestBed.createComponent(DropboxSyncPanel);
  bridge.state.mockResolvedValueOnce(state);
  bridge.command.mockResolvedValueOnce(null);
  await vi.waitFor(() => expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ action: 'discoverOffer' })));
  await first.whenStable();
  expect(first.componentInstance.dialogVisible()).toBe(false);
  first.destroy();
  TestBed.resetTestingModule();
  configureNativeFixture();
  bridge.state.mockResolvedValueOnce(state);
  bridge.command.mockResolvedValueOnce(null);
  const second = TestBed.createComponent(DropboxSyncPanel);
  await vi.waitFor(() => expect(bridge.command).toHaveBeenCalledTimes(2));
  await second.whenStable();
  expect(second.componentInstance.dialogVisible()).toBe(false);
  bridge.command.mockReset().mockResolvedValueOnce({ ticket: 'manual', summary: 'Manual comparison', canReplace: true });
  bridge.state.mockResolvedValueOnce(state);
  const host: HTMLElement = second.nativeElement;
  [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Review latest backup')!.click();
  await vi.waitFor(() => expect(second.componentInstance.dialogVisible()).toBe(true));
  expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({ action: 'preview', current: true }));
});

it('leaves an interrupted native unlock eligible and records a deliberate dismissal for its exact head', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, restoreEnabled: true, passwordStatus: 'REQUIRED' });
  bridge.command.mockResolvedValueOnce({ kind: 'unlock', file: backup });
  const first = TestBed.createComponent(DropboxSyncPanel);
  await vi.waitFor(() => expect(first.componentInstance.screen()).toBe('unlock'));
  first.destroy();
  expect(bridge.command.mock.calls.some(([request]) => request.action === 'dismissOffer')).toBe(false);
  bridge.command.mockResolvedValueOnce({ kind: 'unlock', file: backup });
  const second = TestBed.createComponent(DropboxSyncPanel);
  await vi.waitFor(() => expect(second.componentInstance.screen()).toBe('unlock'));
  bridge.command.mockResolvedValueOnce(undefined);
  second.componentInstance.requestDismiss();
  await vi.waitFor(() => expect(bridge.command).toHaveBeenCalledWith(expect.objectContaining({
    action: 'dismissOffer', kind: 'unlock', fileId: backup.id, revision: backup.revision, contentHash: backup.contentHash,
  })));
});

it('applies same-session native updates without refreshing or discarding a valid restore ticket', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  bridge.command.mockResolvedValueOnce({ ticket: 'restore', summary: 'Review', details: ['Two entries'], canReplace: true });
  await sync.refresh();
  await sync.previewRestore(backup);
  const state = { ...connected, lastVerified: backup.modifiedAt, pendingChanges: true, passwordStatus: 'READY' };
  bridge.events.get('syncState')?.({ namespace: 'other', sessionId: account.id, state });
  bridge.events.get('syncState')?.({ namespace: 'fixture', sessionId: 'old-session', state });
  expect(sync.lastVerified()).toBeNull();
  bridge.events.get('syncState')?.({ namespace: 'fixture', sessionId: account.id, state });
  expect(sync.lastVerified()).toBe(backup.modifiedAt);
  expect(sync.pendingChanges()).toBe(true);
  expect(sync.passwordStatus()).toBe('READY');
  expect(sync.restoreReview()?.details).toEqual(['Two entries']);
  await sync.restore('replace');
  expect(bridge.command).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'restore', ticket: 'restore' }));
  expect(bridge.state).toHaveBeenCalledTimes(1);
});

it('refreshes reset recovery state after failure while preserving the original error', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce(connected);
  await sync.refresh();
  bridge.command.mockRejectedValueOnce({ code: 'NETWORK' });
  bridge.cachedState.mockResolvedValueOnce({ ...connected, passwordResetPending: true, historyStale: true });
  await expect(sync.androidAction('confirmReset', { ticket: 'reset', consent: true }))
    .rejects.toMatchObject({ code: 'network' });
  expect(sync.androidControls().resetPending).toBe(true);
  expect(sync.history()).toEqual([]);
  expect(sync.error()).toBe('network');
  bridge.command.mockRejectedValueOnce({ code: 'REMOTE_CHANGED' });
  bridge.cachedState.mockRejectedValueOnce({ code: 'PROVIDER' });
  await expect(sync.androidAction('resumeReset', { consent: true })).rejects.toMatchObject({ code: 'conflict' });
  expect(sync.error()).toBe('conflict');
  expect(bridge.state).toHaveBeenCalledTimes(1);
});

it('refreshes the native password status after rotation', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce({ ...connected, passwordStatus: 'READY' });
  await sync.refresh();
  bridge.password.mockResolvedValueOnce(undefined);
  bridge.cachedState.mockResolvedValueOnce({ ...connected, passwordStatus: 'ROTATION_PENDING' });
  await sync.rotatePassword('old', 'candidate', 'candidate');
  expect(sync.passwordStatus()).toBe('ROTATION_PENDING');
  expect(bridge.state).toHaveBeenCalledTimes(1);
});

it('prevents confirming an unchecked password and ignores late validation results', async () => {
  bridge.state.mockResolvedValueOnce(connected);
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  panel.openDialog('setup');
  let finishOld!: (result: { failures: string[] }) => void;
  bridge.command.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
  panel.setNewPassword('first candidate');
  panel.confirmation.set('first candidate');
  expect(panel.canConfirm()).toBe(false);
  await vi.waitFor(() => expect(finishOld).toBeTypeOf('function'));

  bridge.command.mockResolvedValueOnce({ failures: [] });
  panel.setNewPassword('second candidate');
  panel.confirmation.set('second candidate');
  expect(panel.canConfirm()).toBe(false);
  await vi.waitFor(() => expect(panel.canConfirm()).toBe(true));
  finishOld({ failures: ['MINIMUM_LENGTH'] });
  await fixture.whenStable();
  expect(panel.passwordRules()).toEqual([]);
  expect(panel.canConfirm()).toBe(true);
  panel.dismiss();
});

it('shows recovery copy details and hides incompatible controls while a reset is pending', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, passwordResetPending: true });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.androidControls().resetPending).toBe(true));
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement;
  const buttons = Array.from(host.querySelectorAll('button'), button => button.textContent?.trim());
  expect(buttons).toContain('Resume password reset');
  expect(buttons).toContain('Review Dropbox files again');
  expect(buttons).not.toContain('Sync now');
  expect(buttons).not.toContain('Create backup');
  bridge.command.mockResolvedValueOnce({ accountName: account.name, files: [backup], pending: true,
    ticket: 'renewed', willBackUpLocalData: true });
  await panel.reviewPasswordReset();
  await fixture.whenStable();
  expect(host.querySelector('dialog')?.textContent).toContain('verified encrypted recovery backup');
  expect(host.querySelector('dialog')?.textContent).toContain(panel.formatDate(backup.modifiedAt));
  panel.dismiss();
});

it('hides native account history when a refresh fails', async () => {
  const sync = TestBed.inject(DropboxSyncService);
  bridge.state.mockResolvedValueOnce({ account: { id: 'generation', name: 'Fixture' },
    backups: [{ id: 'f', revision: '1', path: '/test/Test.ards' }], lastVerified: null });
  await sync.refresh();
  expect(sync.history()).toHaveLength(1);
  bridge.state.mockRejectedValueOnce({ code: 'NETWORK' });
  await expect(sync.refresh()).rejects.toMatchObject({ code: 'network' });
  expect(sync.historyStale()).toBe(true);
  expect(sync.history()).toEqual([]);
});

it('keeps the native retention checkbox compact with a full-sized label target', async () => {
  bridge.state.mockResolvedValueOnce(connected);
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  panel.openDialog('settings');
  bridge.command.mockResolvedValueOnce({
    maxBackupBytes: null, retentionCount: 3, showSize: false, showRetention: true,
  });
  await panel.loadPreferences();
  await fixture.whenStable();

  const host: HTMLElement = fixture.nativeElement;
  const label = host.querySelector<HTMLLabelElement>('dialog label.checkbox')!;
  const checkbox = label.querySelector('input')!;
  expect(checkbox.getBoundingClientRect().width).toBe(19);
  expect(checkbox.getBoundingClientRect().height).toBe(19);
  expect(label.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect(checkbox.checked).toBe(false);
  label.click();
  expect(panel.retentionConsent()).toBe(true);
  panel.dismiss();
  expect(panel.retentionConsent()).toBe(false);
  expect(panel.preferences()).toBeNull();
});

it('unlocks and backs up through the panel when the Android host prohibits restore', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, passwordStatus: 'REQUIRED', restoreEnabled: false });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  const host: HTMLElement = fixture.nativeElement;
  host.querySelectorAll('button').forEach(button => {
    if (button.textContent?.trim() === 'Create backup') button.click();
  });
  const dialog = host.querySelector('dialog')!;
  await vi.waitFor(() => expect(dialog.querySelector('input[autocomplete="current-password"]')).not.toBeNull());
  const field = dialog.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;
  field.value = 'Fixture password';
  field.dispatchEvent(new Event('input'));
  bridge.command.mockResolvedValueOnce(undefined);
  bridge.cachedState.mockResolvedValueOnce({ ...connected, passwordStatus: 'READY', restoreEnabled: false });
  await fixture.whenStable();
  [...dialog.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Unlock backups')!.click();
  await vi.waitFor(() => expect(bridge.backup).toHaveBeenCalledTimes(1));
  expect(bridge.command.mock.calls.map(([request]) => request.action)).toEqual(['unlockHead']);
  await vi.waitFor(() => expect(dialog.open).toBe(false));
});

it('lets Maven complete first backup during native setup without issuing another backup call', async () => {
  bridge.state.mockResolvedValueOnce({ ...connected, backups: [], passwordStatus: 'NOT_CONFIGURED' });
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  const host: HTMLElement = fixture.nativeElement;
  [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Create backup')!.click();
  const dialog = host.querySelector('dialog')!;
  bridge.command.mockResolvedValue({ failures: [] });
  await fixture.whenStable();
  for (const field of dialog.querySelectorAll<HTMLInputElement>('input[autocomplete="new-password"]')) {
    field.value = 'Fixture!Password7';
    field.dispatchEvent(new Event('input'));
  }
  await vi.waitFor(() => expect(panel.canConfirm()).toBe(true));
  await fixture.whenStable();
  bridge.cachedState.mockResolvedValueOnce({ ...connected, passwordStatus: 'READY' });
  bridge.password.mockResolvedValueOnce(undefined);
  [...dialog.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Set backup password')!.click();
  await vi.waitFor(() => expect(dialog.open).toBe(false));
  expect(bridge.password).toHaveBeenCalledTimes(1);
  expect(bridge.backup).not.toHaveBeenCalled();
  expect(panel.sync.history()).toEqual([backup]);
});

it('invalidates retention consent on draft edits, reload, failure, success and host lock', async () => {
  bridge.state.mockResolvedValueOnce(connected);
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  panel.openDialog('settings');
  const preferences = { maxBackupBytes: null, retentionCount: 3, showSize: false, showRetention: true };
  const reload = async () => {
    bridge.command.mockResolvedValueOnce(preferences);
    await panel.loadPreferences();
    await fixture.whenStable();
  };
  const host: HTMLElement = fixture.nativeElement;
  const approve = async () => {
    host.querySelector<HTMLInputElement>('dialog .checkbox input')!.click();
    await fixture.whenStable();
  };
  await reload();
  await approve();
  panel.setRetentionDraft('4');
  expect(panel.retentionConsent()).toBe(false);
  await expect(panel.saveRetention()).rejects.toMatchObject({ code: 'configuration' });
  await approve();
  await reload();
  expect(panel.retentionConsent()).toBe(false);
  await approve();
  bridge.command.mockRejectedValueOnce({ code: 'NETWORK' });
  await expect(panel.saveRetention()).rejects.toMatchObject({ code: 'network' });
  expect(panel.retentionConsent()).toBe(false);
  await fixture.whenStable();
  await approve();
  bridge.command.mockResolvedValueOnce(preferences);
  await panel.saveRetention();
  expect(panel.retentionConsent()).toBe(false);
  await fixture.whenStable();
  await approve();
  panel.sync.setHostAccess(false);
  await fixture.whenStable();
  expect(panel.retentionConsent()).toBe(false);
  expect(panel.preferences()).toBeNull();
  expect(bridge.command.mock.calls.filter(([request]) => request.action === 'retention')).toHaveLength(2);
  expect(bridge.cancel).not.toHaveBeenCalled();
});

it('drops native preferences on account change without cancelling unrelated work on settings dismissal', async () => {
  bridge.state.mockResolvedValueOnce(connected);
  const fixture = TestBed.createComponent(DropboxSyncPanel);
  const panel = fixture.componentInstance;
  await vi.waitFor(() => expect(panel.sync.account()).toEqual(account));
  panel.openDialog('settings');
  const preferences = { maxBackupBytes: null, retentionCount: 3, showSize: false, showRetention: true };
  bridge.command.mockResolvedValueOnce(preferences);
  await panel.loadPreferences();
  panel.setRetentionConsent(true);
  const deferredBackup = deferred();
  bridge.backup.mockImplementationOnce(async () => {
    await deferredBackup.promise;
    return { decision: 'CURRENT', uploaded: null, cleanupWarning: null };
  });
  const backupRequest = panel.sync.syncNow();
  await vi.waitFor(() => expect(bridge.backup).toHaveBeenCalledOnce());
  panel.dismiss();
  expect(bridge.cancel).not.toHaveBeenCalled();
  deferredBackup.resolve();
  await backupRequest;
  panel.openDialog('settings');
  bridge.command.mockResolvedValueOnce(preferences);
  await panel.loadPreferences();
  panel.setRetentionConsent(true);
  bridge.state.mockResolvedValueOnce({ ...connected, account: { id: 'another', name: 'Another' } });
  bridge.events.get('authorization')?.({ namespace: 'fixture' });
  await vi.waitFor(() => expect(panel.sync.account()?.id).toBe('another'));
  await fixture.whenStable();
  expect(panel.retentionConsent()).toBe(false);
  expect(panel.preferences()).toBeNull();
  expect(panel.dialogVisible()).toBe(false);
});
