import { createEnvironmentInjector } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { encodeBackup, openBackup } from '@ng-ar/backup-core';
import { ManualBackupService, provideManualBackup } from '@ng-ar/manual-backup';

export async function exerciseManualSuite(app) {
  document.getElementById('result').textContent = 'Manual backup interoperability';
  const fixture = registerPlugin('ManualSuiteFixture');
  const secret = 'Manual fixture river stones';
  const next = 'Manual fixture apricot grove';
  const original = 'Synthetic native note தமிழ்';
  const imported = 'Synthetic browser note संस्कृतम्';
  let current = original;
  let revision = 0;
  let hostReads = 0;
  const adapter = {
    async snapshot() {
      hostReads++;
      return { bytes: new Blob([current]), revision: String(revision), fingerprint: current };
    },
    async preview(bytes) {
      hostReads++;
      return { summary: await bytes.text(), canReplace: true, canMerge: false };
    },
    async applyRestore(bytes, mode, expected, signal) {
      const payload = await bytes.text();
      signal.throwIfAborted();
      if (mode !== 'replace' || expected !== String(revision)) throw Error('Invalid synthetic restore transaction');
      current = payload;
      revision++;
    },
  };
  const providers = provideManualBackup({ appName: 'Synthetic', namespace: 'manual-fixture',
    filename: () => 'manual-fixture.ards', requireEncryptedRestore: true, restoreExtensions: ['ards'], adapter });
  const injector = createEnvironmentInjector(providers, app.injector);
  const service = injector.get(ManualBackupService);
  try {
    await service.whenAuthorizationReady();
    const bridge = registerPlugin('NgArManualBackup');
    const namespace = 'manual-fixture';
    const { authorization } = await bridge.bindAuthorization({ namespace });
    const retired = { namespace, authorization };
    await fixture.replaceAuthorization({ allow: false });
    service.setHostAccess(false);
    await fixture.replaceAuthorization({ allow: true });
    service.setHostAccess(true);
    await service.whenAuthorizationReady();
    for (const [method, options] of [
      ...['create', 'change', 'reset'].map(action => ['password', { action }]),
      ['prepare', { filename: 'stale.ards' }], ['decode', {}], ['pick', {}], ['save', {}], ['share', {}],
    ]) {
      try { await bridge[method]({ ...retired, ...options }); }
      catch (error) { if (error.code === 'PERMISSION') continue; throw error; }
      throw Error('A delayed manual request crossed a native authorization boundary');
    }
    const state = await service.refreshPasswordState();
    if (state === 'not-configured') await service.setPassword(secret, secret);
    else await service.resetPassword(secret, secret, true);
    const biometric = await bridge.biometricAvailability({ namespace,
      authorization: (await bridge.bindAuthorization({ namespace })).authorization });
    if (biometric.status !== 'DISABLED') throw Error('Disabled manual biometric preference was not honored');
    const filenameOptions = { namespace, authorization: (await bridge.bindAuthorization({ namespace })).authorization,
      maximumBytes: 8192, maxDecodedBackupBytes: 8192, filename: 'synthetic.cnbak', restoreExtensions: ['ards'] };
    const rejectFilename = async prepare => {
      try { await prepare(); }
      catch (error) { if (error.code === 'CONFIGURATION') return; throw error; }
      throw Error('Native preparation accepted a filename excluded by its restore allowlist');
    };
    await rejectFilename(() => bridge.prepare({ ...filenameOptions, bytes: btoa('notes') }));
    const stagedNameProbe = await bridge.beginFile({ ...filenameOptions, restore: false, size: 5 });
    try {
      await bridge.appendFile({ ...filenameOptions, id: stagedNameProbe.id, requestId: 'manual-name-probe',
        offset: 0, bytes: btoa('notes') });
      await rejectFilename(() => bridge.prepareFile({ ...filenameOptions, id: stagedNameProbe.id, requestId: 'manual-name-probe' }));
    } finally { await bridge.release({ ...filenameOptions, id: stagedNameProbe.id }); }
    const prepared = await service.prepare();
    const { bytes } = await fixture.preparedBytes({ id: prepared.id });
    const stored = new File([Uint8Array.from(atob(bytes), char => char.charCodeAt(0))], 'manual-fixture.ards');
    if (await (await openBackup(stored, 8192, secret)).text() !== original) throw Error('Native-to-browser manual payload');
    const browserBackup = await encodeBackup(new Blob([imported]), 8192, 8192, secret, true);
    const rejectPlaintext = async manual => {
      const reads = hostReads;
      try { await manual.preview(new File(['Synthetic plaintext'], 'plain.ards')); }
      catch (error) {
        if (error.code !== 'invalid-backup' || hostReads !== reads) throw error;
        return;
      }
      throw Error('Strict native manual restore exposed plaintext');
    };
    await rejectPlaintext(service);
    const review = await service.preview(new File([browserBackup], 'browser.ards'));
    await service.restore(review.id, 'replace', true);
    if (current !== imported) throw Error('Browser-to-native manual transaction');
    await service.changePassword(secret, next, next);
    const historical = await service.preview(stored, secret);
    await service.restore(historical.id, 'replace', true);
    if (current !== original) throw Error('Native historical manual restore transaction');
    const files = createEnvironmentInjector(provideManualBackup({ appName: 'Synthetic', namespace, adapter,
      nativeFiles: {}, requireEncryptedRestore: true, restoreExtensions: ['ards'] }), app.injector);
    try {
      const manual = files.get(ManualBackupService);
      await manual.whenAuthorizationReady();
      await rejectPlaintext(manual);
      const output = await manual.prepare();
      if (output.size <= 0) throw Error('Missing verified file-backed output');
      manual.discardPrepared(output.id);
      const protectedInput = new File([browserBackup], 'browser-file-path.ards');
      try { await manual.preview(protectedInput, 'wrong historical password'); }
      catch (error) { if (error.code !== 'wrong-password') throw error; }
      if (manual.review()) throw Error('Wrong historical password produced a preview');
      const fileReview = await manual.retryPreview(secret);
      await manual.restore(fileReview.id, 'replace', true);
      if (current !== imported) throw Error('Maven file-backed preview did not restore exact data');
    } finally { files.destroy(); }
    // Keep an incomplete staging handle until the smoke script kills the actual Android process.
    const stagedAccess = { namespace, authorization: (await bridge.bindAuthorization({ namespace })).authorization };
    const stage = await bridge.beginFile({ ...stagedAccess, size: 32, restore: false });
    await bridge.appendFile({ ...stagedAccess, id: stage.id, requestId: 'abrupt-restart-fixture', offset: 0, bytes: btoa('synthetic') });
    if ((await fixture.stagedFileCount()).count < 1) throw Error('Missing process-death staging sentinel');
    localStorage.setItem('manual-fixture-interrupted', JSON.stringify({ ...stagedAccess, id: stage.id }));
  } finally {
    injector.destroy();
  }
}

export async function verifyManualCredentialAfterRestart(app) {
  const unavailable = async () => { throw Error('Credential probe needs no application payload'); };
  const adapter = { snapshot: unavailable, preview: unavailable, applyRestore: unavailable };
  const injector = createEnvironmentInjector(provideManualBackup({ appName: 'Synthetic', namespace: 'manual-fixture', adapter }), app.injector);
  try {
    const service = injector.get(ManualBackupService);
    await service.whenAuthorizationReady();
    if (await service.refreshPasswordState() !== 'configured') throw Error('Manual credential did not persist');
    const interrupted = JSON.parse(localStorage.getItem('manual-fixture-interrupted') ?? 'null');
    if (!interrupted) throw Error('Missing interrupted process state');
    if ((await registerPlugin('ManualSuiteFixture').stagedFileCount()).count !== 0) throw Error('Orphaned manual staging survived restart');
    const bridge = registerPlugin('NgArManualBackup');
    try {
      await bridge.appendFile({ ...interrupted, requestId: 'expired-restart-fixture', offset: 9, bytes: btoa('stale') });
      throw Error('Old process staging handle was accepted');
    } catch (error) { if (error.code !== 'PERMISSION') throw error; }
    localStorage.removeItem('manual-fixture-interrupted');
  } finally {
    injector.destroy();
  }
}

export async function exerciseManualMemory(app) {
  const fixture = registerPlugin('ManualSuiteFixture');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const surface = canvas.getContext('2d');
  surface.fillStyle = 'green';
  surface.fillRect(0, 0, 512, 512);
  surface.strokeText('Synthetic receipt', 30, 30);
  const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'));
  const random = new Uint8Array(4 * 1024 * 1024);
  for (let offset = 0; offset < random.length; offset += 65536) crypto.getRandomValues(random.subarray(offset, offset + 65536));
  const snapshot = new Blob([random, ...Array(Math.ceil(random.length / jpeg.size)).fill(jpeg)]);
  const adapter = {
    async snapshot() { return { bytes: snapshot, revision: '1', fingerprint: 'synthetic-media' }; },
    async preview(bytes) {
      if (bytes.size !== snapshot.size) throw Error('Invalid media snapshot length');
      const prefix = new Uint8Array(await bytes.slice(0, random.length).arrayBuffer());
      if (!prefix.every((value, index) => value === random[index])) throw Error('Invalid round trip of synthetic media');
      await fixture.memorySample({ stage: 'previewed', bytes: bytes.size });
      return { summary: 'Synthetic media' };
    },
    async applyRestore() {},
  };
  const injector = createEnvironmentInjector(provideManualBackup({ appName: 'Synthetic', namespace: 'manual-fixture',
    filename: () => 'manual-fixture.ards', adapter }), app.injector);
  try {
    const manual = injector.get(ManualBackupService);
    await manual.whenAuthorizationReady();
    await fixture.memorySample({ stage: 'snapshot', bytes: snapshot.size });
    const prepared = await manual.prepare();
    await fixture.memorySample({ stage: 'prepared', bytes: prepared.size });
    const { bytes } = await fixture.preparedBytes({ id: prepared.id, memory: true });
    const file = new File([Uint8Array.from(atob(bytes), character => character.charCodeAt(0))], 'media.ards');
    await fixture.memorySample({ stage: 'transferred', bytes: bytes.length });
    await manual.preview(file);
  } finally {
    injector.destroy();
  }
}
