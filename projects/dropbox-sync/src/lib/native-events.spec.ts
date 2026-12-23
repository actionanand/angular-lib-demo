import { TestBed } from '@angular/core/testing';
import { beforeEach, expect, it, vi } from 'vitest';
import { DropboxSyncService, provideDropboxSync } from './dropbox-sync.service';
import { DropboxSyncPanel } from './settings-panel';

const bridge = vi.hoisted(() => ({
  state: vi.fn(), cachedState: vi.fn(), command: vi.fn(), password: vi.fn(), bridgePrivacy: vi.fn(),
  addListener: vi.fn(), remove: vi.fn(), connect: vi.fn(), cancel: vi.fn(),
  backup: vi.fn(), cancelReview: vi.fn(),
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
  bridge.cancelReview.mockResolvedValue(undefined);
  bridge.backup.mockResolvedValue(undefined);
  bridge.cachedState.mockResolvedValue(undefined);
  bridge.bridgePrivacy.mockResolvedValue({ private: true });
  TestBed.configureTestingModule({ providers: provideDropboxSync({
    appName: 'Native events', namespace: 'fixture', directory: '/test', prefix: 'Test',
    showAndroidRetentionSettings: true,
    passwordProtection: true,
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
  expect(bridge.cancel).toHaveBeenCalledTimes(1);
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
  let finish!: () => void;
  bridge.backup.mockImplementationOnce(() => new Promise<void>(done => { finish = done; }));
  const backupRequest = panel.sync.syncNow();
  await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
  panel.dismiss();
  expect(bridge.cancel).not.toHaveBeenCalled();
  finish();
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
