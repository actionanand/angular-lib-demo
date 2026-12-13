import { TestBed } from '@angular/core/testing';
import { beforeEach, expect, it, vi } from 'vitest';
import { DropboxSyncService, provideDropboxSync } from './dropbox-sync.service';

const bridge = vi.hoisted(() => ({
  state: vi.fn(), cachedState: vi.fn(), command: vi.fn(), password: vi.fn(), bridgePrivacy: vi.fn(),
  addListener: vi.fn(), remove: vi.fn(), connect: vi.fn(), cancel: vi.fn(),
  events: new Map<string, (event: unknown) => void>(),
}));
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => bridge,
  Capacitor: { getPlatform: () => 'android', isPluginAvailable: () => true },
}));

beforeEach(() => {
  vi.clearAllMocks();
  bridge.events.clear();
  bridge.addListener.mockImplementation(async (name: string, listener: (event: unknown) => void) => {
    bridge.events.set(name, listener);
    return { remove: bridge.remove };
  });
  bridge.remove.mockResolvedValue(undefined);
  bridge.connect.mockResolvedValue(undefined);
  bridge.cancel.mockResolvedValue(undefined);
  bridge.cachedState.mockResolvedValue(undefined);
  bridge.bridgePrivacy.mockResolvedValue({ private: true });
  TestBed.configureTestingModule({ providers: provideDropboxSync({
    appName: 'Native events', namespace: 'fixture', directory: '/test', prefix: 'Test',
    adapter: {
      async snapshot() { throw new Error('unused'); },
      async preview() { throw new Error('unused'); },
      async applyRestore() { throw new Error('unused'); },
    },
  }) });
});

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
  expect(bridge.remove).toHaveBeenCalledTimes(3);
});

const account = { id: 'generation', name: 'Fixture' };
const backup = { id: 'f', revision: '1', path: '/test/Test.ards', size: 12, contentHash: 'example',
  modifiedAt: '2026-12-13T09:00:00Z' };
const connected = { account, backups: [backup], lastVerified: null, passwordResetEnabled: true };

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
