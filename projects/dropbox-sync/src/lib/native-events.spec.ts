import { TestBed } from '@angular/core/testing';
import { beforeEach, expect, it, vi } from 'vitest';
import { DropboxSyncService, provideDropboxSync } from './dropbox-sync.service';

const bridge = vi.hoisted(() => ({
  state: vi.fn(), addListener: vi.fn(), remove: vi.fn(), connect: vi.fn(), cancel: vi.fn(),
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
  expect(bridge.remove).toHaveBeenCalledTimes(2);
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
