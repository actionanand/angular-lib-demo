import '@angular/compiler';
import { createEnvironmentInjector } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { registerPlugin } from '@capacitor/core';
import { DropboxSyncError, DropboxSyncService, provideDropboxSync, provideNativeDropboxSync } from '@ng-ar/dropbox-sync';

const native = registerPlugin('NgArDropboxSync');
const controls = registerPlugin('FixtureControls');
const fixture = (action, args) => controls.action({ ...args, action });
const trace = event => fixture('mark', { event });
const output = document.getElementById('result');
const password = 'Saffron meadow quiet';
const rotated = 'Cardamom valley rains';
const recovered = 'Apricot river afternoon';
const config = {
  appName: 'Fixture', namespace: 'persistent', directory: '/persistent', prefix: 'Fixture',
  passwordProtection: true, retentionScope: 'managed-directory',
  compressionEnabled: true, requireEncryptedRestore: true, maxDecodedBackupBytes: 512 * 1024,
};
let tracingReset = false;
let onRestoreDispatched;
let onPreviewDispatched;

// Observe the actual packed service's bridge round trip. The test never logs arguments or results.
const capacitor = window.Capacitor;
const nativePromise = capacitor.nativePromise.bind(capacitor);
capacitor.nativePromise = (plugin, method, options) => {
  if (plugin === 'NgArDropboxSync' && method === 'command' && options.action === 'preview' && onPreviewDispatched) {
    const result = nativePromise(plugin, method, options);
    onPreviewDispatched();
    onPreviewDispatched = undefined;
    return result;
  }
  if (plugin === 'NgArDropboxSync' && method === 'command' && options.action === 'restore' && onRestoreDispatched) {
    const result = nativePromise(plugin, method, options);
    onRestoreDispatched();
    onRestoreDispatched = undefined;
    return result;
  }
  if (!tracingReset || plugin !== 'NgArDropboxSync' || method !== 'cachedState') {
    return nativePromise(plugin, method, options);
  }
  void trace('cached_state_begin').catch(() => undefined);
  return nativePromise(plugin, method, options).then(result => {
    void trace('cached_state_end').catch(() => undefined);
    return result;
  }, error => {
    void trace('cached_state_rejected').catch(() => undefined);
    throw error;
  });
};

function check(condition, message) {
  if (!condition) throw Error(message);
}

async function eventually(read, message) {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const result = await read();
    if (result) return result;
    check(Date.now() < deadline, message);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

async function rejects(action, code) {
  try {
    await action();
  } catch (error) {
    check(error.code === code, 'Expected ' + code + ', received ' + (error.code || error.message));
    return;
  }
  throw Error('Expected failure ' + code);
}

async function negativeChecks() {
  const scope = { namespace: 'fixture', configuration: {
    appKey: '', enabled: true, directory: '/fixture', prefix: 'Fixture', extension: 'ards', maximumBytes: null,
    passwordProtection: false, compressionEnabled: true, retentionCount: null, retentionScope: 'OWNED_ONLY',
  } };
  check((await native.bridgePrivacy()).private, 'Privacy configuration');
  await rejects(() => native.state({ ...scope, configuration: { ...scope.configuration, passwordProtection: true } }),
    'SETUP_REQUIRED');
  await rejects(() => native.restorePolicy({ ...scope, configuration: {
    ...scope.configuration, requireEncryptedRestore: true,
  } }), 'SETUP_REQUIRED');
  let history;
  const listener = await native.addListener('syncState', event => {
    if (event.namespace === scope.namespace) history = event.state;
  });
  await fixture('historyFailFirst');
  const connection = native.connect(scope);
  const firstState = native.state(scope).catch(error => {
    check(error.code === 'NETWORK', 'Unexpected first listing failure');
  });
  await connection;
  await firstState;
  const text = 'source-1';
  const bytes = new TextEncoder().encode(text);
  const block = await crypto.subtle.digest('SHA-256', bytes);
  const digest = await crypto.subtle.digest('SHA-256', block);
  const contentHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const metadata = { ...scope, revision: text, format: 'fixture-v1', length: bytes.length, contentHash };
  await rejects(() => native.beginSnapshot({ ...metadata, revision: 'old' }), 'LOCAL_CHANGED');
  const { id } = await native.beginSnapshot(metadata);
  await native.appendSnapshot({ ...scope, id, offset: 0, chunk: btoa(text) });
  await native.finishSnapshot({ ...scope, id });
  const initial = await eventually(async () => (await fixture('historyStats')).listings === 1 && history?.account && history,
    'First history listing was not attempted');
  check(initial.historyStale, 'Failed first listing exposed verified history');
  const verifiedScope = { ...scope, sessionId: initial.account.id };
  const discovery = await fixture('historyHoldDiscovery');
  try {
    await eventually(async () => (await fixture('historyStats')).listings === 2, 'Held discovery did not reach the provider');
    const held = await native.cachedState(verifiedScope);
    check(held.operation?.id === discovery.id && held.operation.active && held.historyStale,
      'The observer loaded history while discovery owned the engine');
  } finally {
    await fixture('historyReleaseListing');
  }
  await eventually(() => history && !history.historyStale, 'History did not recover after ownership ended');
  await listener.remove();
  check(history.account.id === initial.account.id && history.backups.length === 0, 'Recovered empty history changed session');
  await native.cachedState(verifiedScope);
  await native.cachedState(verifiedScope);
  const recovered = await fixture('historyStats');
  check(recovered.listings === 3 && recovered.uploads === 0, 'History duplicated a listing or attempted an upload');
  await trace('history_recovery_done');
  await rejects(() => native.backup({ ...verifiedScope, sessionId: 'stale', force: true }), 'SESSION_CHANGED');
  await rejects(() => native.password({ ...verifiedScope, sessionId: 'stale', action: 'create',
    password, confirmation: password }), 'SESSION_CHANGED');
  await native.backup({ ...verifiedScope, force: true });
  // Exercise service teardown and immediate consecutive starts with no artificial delay.
  for (let attempt = 0; attempt < 3; attempt++) await native.backup({ ...verifiedScope, force: false });
  const state = await native.state(scope);
  check(state.account && state.lastVerified && state.backups.length === 1, 'Unverified prepared backup');
  const [file] = state.backups;
  const session = { ...scope, sessionId: state.account.id };
  const preview = () => native.command({ ...session, action: 'preview', fileId: file.id, revision: file.revision });
  const restore = ticket => native.command({ ...session, action: 'restore', ticket, mode: 'replace', consent: true });
  const denied = await preview();
  check(denied.ticket && !denied.canReplace, 'Native adapter capability');
  await rejects(() => restore(denied.ticket), 'INVALID_SELECTION');
  const dismissed = await preview();
  await native.command({ ...session, action: 'dismiss', ticket: dismissed.ticket });
  await rejects(() => restore(dismissed.ticket), 'INVALID_SELECTION');
  const beforeRevoke = await fixture('historyStats');
  await fixture('historyHoldListing');
  const listing = native.state(scope).then(state => ({ state }), error => ({ code: error.code }));
  try {
    await eventually(async () => (await fixture('historyStats')).listings > beforeRevoke.listings,
      'History listing did not reach the held provider');
    await fixture('historyHostAccess', { allowed: false });
  } finally {
    await fixture('historyReleaseListing');
  }
  const revoked = await listing;
  check(revoked.code === 'SESSION_CHANGED' || (revoked.state?.account === null && !revoked.state.backups.length),
    'A listing exposed history after the host revoked access');
  await rejects(() => native.cachedState(session), 'SESSION_CHANGED');
  await fixture('historyHostAccess', { allowed: true });
  await native.connect(scope);
  const replacement = await native.state(scope);
  check(replacement.account.id !== session.sessionId && replacement.backups.length === 1, 'Replacing the session did not reload history');
  await rejects(() => native.cachedState(session), 'SESSION_CHANGED');
  await fixture('historyRateLimit');
  const beforeLimit = await fixture('historyStats');
  for (let attempt = 0; attempt < 3; attempt++) {
    check((await native.state(scope)).historyStale, 'Provider backoff exposed current history');
  }
  const afterLimit = await fixture('historyStats');
  check(afterLimit.listings === beforeLimit.listings + 1 && afterLimit.uploads === beforeLimit.uploads,
    'Maven backoff did not suppress repeated provider requests');
  const notifications = await native.notifications({ ...scope, action: 'status' });
  check(!notifications.managed, 'Notification permission management should be opt-in');
  await trace(notifications.granted ? 'notification_granted' : 'notification_denied');
}

const noJsAdapter = {
  async snapshot() { throw Error('Unexpected JavaScript native snapshot'); },
  async preview() { throw Error('Unexpected JavaScript native preview'); },
  async applyRestore() { throw Error('Unexpected JavaScript native restore'); },
};

async function interop(app, android, nativeFile) {
  const stored = async file => atob((await fixture('read', file)).bytes);
  check((await stored(nativeFile)).charCodeAt(8) === 3, 'Maven must write ARDS v3');
  let browserNotes = ['Browser placeholder'];
  let revision = 1;
  const account = { id: 'same-synthetic-remote', name: 'Synthetic shared remote' };
  const transport = {
    async connect() {},
    async disconnect() {},
    async account() { return account; },
    async list() { return (await fixture('list')).files; },
    async create(path, blob) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return fixture('create', { path, bytes: btoa(String.fromCharCode(...bytes)) });
    },
    async download(file) {
      return new Blob([Uint8Array.from(atob((await fixture('read', file)).bytes), byte => byte.charCodeAt(0))]);
    },
  };
  const adapter = {
    async snapshot() {
      const bytes = JSON.stringify({ schema: 1, notes: browserNotes });
      return { bytes: new Blob([bytes]), revision: String(revision), fingerprint: bytes };
    },
    async preview(bytes) {
      const value = JSON.parse(await bytes.text());
      check(value.schema === 1 && Array.isArray(value.notes), 'Browser payload schema');
      return { summary: value.notes.join(', ') };
    },
    async applyRestore(bytes, mode, expected) {
      if (String(revision) !== expected || mode !== 'replace') throw new DropboxSyncError('local-changed');
      browserNotes = JSON.parse(await bytes.text()).notes;
      revision++;
    },
  };
  const injector = createEnvironmentInjector(provideDropboxSync({ ...config, retentionScope: 'owned-only', adapter }, transport), app.injector);
  try {
    const browser = injector.get(DropboxSyncService);
    await browser.connect();
    await browser.previewRestore(nativeFile, rotated);
    await browser.restore('replace');
    check(browserNotes.includes('Initial தமிழ் संस्कृतम्'), 'Native-to-browser replacement');
    browserNotes = ['Browser backup संस्कृतम्'];
    revision++;
    await browser.createBackup(rotated);
    const [browserFile] = browser.history();
    check(browserFile.id !== nativeFile.id, 'Browser backup did not become head');
    check((await stored(browserFile)).charCodeAt(8) === 3, 'Browser must write ARDS v3');
    await android.previewRestore(browserFile);
    await android.restore('replace');
    check((await fixture('local')).notes[0] === browserNotes[0], 'Browser-to-native replacement');
  } finally {
    injector.destroy();
  }
}

async function firstProcess(app, sync) {
  await trace('first_start');
  output.textContent = 'Review-only and prepared snapshot checks';
  await negativeChecks();
  await trace('negative_done');
  output.textContent = 'Connect persistent fixture';
  await sync.connect();
  const manual = sync.schedule();
  // Exercise explicit encrypted backup without also generating the same backup during setup.
  output.textContent = 'Configure and create backup password';
  await sync.setAndroidSchedule({ ...manual, frequency: 'off' });
  await sync.setAndroidBackupPassword('create', password, password);
  await sync.setAndroidSchedule(manual);
  output.textContent = 'Create and authenticate encrypted backup';
  await sync.createBackup();
  await sync.setAndroidBackupPassword('unlock', password);
  check(sync.history().length >= 1 && sync.lastVerified(), 'Encrypted backup not verified');
  output.textContent = 'Check native discovery eligibility';
  check(!(await sync.androidAction('discoverOffer', {})), 'Synchronized native dataset offered automatic restore');
  const [original] = sync.history();
  const priorNotes = JSON.stringify((await fixture('local')).notes);
  const plaintext = await fixture('create', { path: '/persistent/Fixture.ards',
    bytes: btoa(JSON.stringify({ schema: 1, notes: ['Synthetic plaintext'] })) });
  try {
    await sync.refresh();
    await rejects(() => sync.previewRestore(plaintext), 'invalid-backup');
    check(sync.restoreReview() === null && JSON.stringify((await fixture('local')).notes) === priorNotes,
      'Strict native Dropbox restore exposed plaintext');
  } finally {
    await fixture('removeFixtureFile', { id: plaintext.id });
    await sync.refresh();
  }
  output.textContent = 'Discard preview before the operation ID arrives';
  const departed = new AbortController();
  onPreviewDispatched = () => departed.abort();
  await rejects(() => sync.previewRestore(original, undefined, true, departed.signal), 'cancelled');
  check(sync.restoreReview() === null, 'A departed waiter received a restore review');
  output.textContent = 'Recreate the Activity during a native preview';
  await fixture('holdReviewDownload');
  void sync.previewRestore(original, undefined, true).catch(() => undefined);
  await eventually(async () => (await fixture('reviewDownload')).state === 'waiting', 'Review did not reach the native download');
  const operation = await eventually(() => sync.activeOperation()?.minimized && sync.activeOperation(),
    'Native preview did not automatically minimize');
  await fixture('recreateForPreview', { id: operation.id });
}

async function afterActivityRecreation(app, sync, id) {
  output.textContent = 'Reattach and cancel an exact native preview';
  await sync.refresh();
  check((await fixture('reviewDownload')).state === 'waiting', 'Recreating the Activity cancelled native work');
  check(sync.activeOperation()?.id === id && sync.activeOperation()?.minimized, 'Recreated Activity did not reattach');
  await rejects(() => sync.createBackup(), 'busy');
  check(await sync.minimizeOperation(id, false), 'Could not reopen the operation by ID');
  check(await sync.minimizeOperation(id, true), 'Could not manually minimize the operation');
  check(!(await sync.cancelOperation('obsolete')), 'Stale operation ID cancelled a live preview');
  check(await sync.cancelOperation(id), 'Exact native cancellation was rejected');
  await eventually(async () => (await fixture('reviewDownload')).state === 'cancelled' && !sync.busy(),
    'Cancelling the review did not release the native download');
  await sync.refresh();
  const original = await eventually(() => sync.history()[0], 'Recreated Activity did not reload history');
  const oldSession = sync.account().id;
  await trace('activity_reattached');
  output.textContent = 'Confirm detached replacement';
  await fixture('write', { notes: ['Local change'] });
  const routeInjector = createEnvironmentInjector(provideNativeDropboxSync({ ...config, nativeOnly: true }), app.injector);
  const routeSync = routeInjector.get(DropboxSyncService);
  await routeSync.refresh();
  await trace('detached_preview_begin');
  await routeSync.previewRestore(original);
  await trace('detached_preview_end');
  check(routeSync.restoreReview().details.includes('1 incoming'), 'Missing preview details');
  onRestoreDispatched = () => {
    routeInjector.destroy();
    void trace('detached_restore_dispatched').catch(() => undefined);
  };
  await routeSync.restore('replace');
  await trace('detached_restore_end');
  check((await fixture('local')).notes[0].startsWith('Initial'), 'Replacement did not commit');
  await sync.refresh();
  const [restoreId] = sync.unconsumedRestoreOperationIds();
  check(restoreId, 'Destroying the original route lost the committed restore report');
  check((await sync.consumeNativeRestoreReport(restoreId))?.changed, 'Exact restore report was not delivered');
  check(!(await sync.consumeNativeRestoreReport(restoreId)), 'Restore report was delivered twice');
  await rejects(() => sync.restore('replace'), 'conflict');
  output.textContent = 'Guard merge, stale revisions and rollback';
  await fixture('write', { notes: ['Merge me'] });
  await sync.previewRestore(original, password);
  await sync.restore('merge');
  check((await fixture('local')).notes.length === 2, 'Merge did not commit');
  await sync.previewRestore(original, password);
  await fixture('write', { notes: ['Stale local'] });
  await rejects(() => sync.restore('replace'), 'local-changed');
  await sync.previewRestore(original, password);
  await fixture('remoteEdit', { id: original.id });
  await rejects(() => sync.restore('replace'), 'conflict');
  await sync.refresh();
  const [updated] = sync.history();
  await sync.previewRestore(updated, password);
  await fixture('rejectRestore');
  await rejects(() => sync.restore('replace'), 'provider');
  check((await fixture('local')).notes[0] === 'Stale local', 'Failed transaction did not roll back');
  await sync.previewRestore(updated, password);
  sync.dismissRestore();
  await rejects(() => sync.restore('replace'), 'conflict');
  output.textContent = 'Reconnect native account';
  await sync.connect();
  await trace('reconnected');
  check(sync.account().id !== oldSession, 'Session survived reauthorization');
  output.textContent = 'Preview after reconnecting';
  await sync.previewRestore(updated, password);
  await trace('reconnected_preview_done');
  output.textContent = 'Restore after reconnecting';
  await sync.restore('replace');
  await trace('reconnected_restore_done');
  output.textContent = 'Rotate native password';
  await sync.rotatePassword(password, rotated, rotated);
  check(sync.passwordStatus() === 'READY', 'Rotation state was not refreshed');
  await trace('restore_done');
  output.textContent = 'Browser and native encrypted restore';
  await interop(app, sync, sync.history()[0]);
  await trace('interop_done');
  tracingReset = true;
  output.textContent = 'Review password reset';
  await trace('reset_review_begin');
  const review = await sync.androidAction('reviewReset', {});
  await trace('reset_review_end');
  check(review.willBackUpLocalData && review.files.length > 0 && !review.pending, 'Reset review');
  await fixture('interruptDeletion');
  output.textContent = 'Confirm password reset and interrupt deletion';
  await trace('reset_confirm_begin');
  await rejects(() => sync.androidAction('confirmReset', { ticket: review.ticket, consent: true,
    password: recovered, confirmation: recovered }), 'network');
  await trace('reset_confirm_end');
  check(sync.androidControls().resetPending, 'Interrupted reset was not reflected immediately');
  check((await fixture('list')).files.length > review.files.length, 'Reset did not save recovery before deletion');
  await trace('recovery_asserted');
  await trace('remote_change_begin');
  await fixture('remoteEdit', { id: review.files[0].id });
  await trace('remote_change_end');
  await trace('restart_persist_begin');
  await fixture('record', { session: sync.account().id });
  await trace('restart_persist_end');
  output.textContent = 'DROPBOX_RESTART_REQUIRED';
  await trace('restart_required');
}

async function afterProcessRestart(sync, oldSession) {
  tracingReset = true;
  await trace('cold_start');
  output.textContent = 'Cold recovery and renewed reset review';
  await sync.refresh();
  await trace('cold_refresh_end');
  check(sync.account() && sync.account().id !== oldSession, 'Cold start reused old session');
  check(sync.androidControls().resetPending, 'Cold start lost interrupted reset');
  await rejects(() => sync.androidAction('resumeReset', { consent: true }), 'conflict');
  await trace('resume_conflict');
  check(sync.androidControls().resetPending, 'Changed listing lost pending reset');
  await trace('renewed_review_begin');
  const review = await sync.androidAction('reviewReset', {});
  await trace('renewed_review_end');
  check(review.pending && review.files.length > 0, 'Renewed review missing');
  await trace('renewed_confirm_begin');
  const result = await sync.androidAction('confirmReset', { ticket: review.ticket, consent: true });
  await trace('renewed_confirm_end');
  check(result.recovery && !sync.androidControls().resetPending, 'Renewed reset did not finish');
  await sync.refresh();
  check(sync.history().length === 1, 'Only the verified recovery should remain');
  await sync.previewRestore(result.recovery, recovered);
  await sync.restore('replace');
  check((await fixture('local')).notes[0] === 'Browser backup संस्कृतम्', 'Verified recovery payload');
  output.textContent = 'DROPBOX_FIXTURE_PASS';
  await trace('fixture_pass');
}

try {
  const app = await createApplication();
  const injector = createEnvironmentInjector(provideDropboxSync({ ...config, adapter: noJsAdapter }), app.injector);
  const sync = injector.get(DropboxSyncService);
  const { session, preview } = await fixture('phase');
  if (session) await afterProcessRestart(sync, session);
  else if (preview) await afterActivityRecreation(app, sync, preview);
  else await firstProcess(app, sync);
} catch (error) {
  output.textContent = 'DROPBOX_FIXTURE_FAIL ' + output.textContent + ': ' + (error.code || error.message);
  await trace('fixture_fail').catch(() => undefined);
}
