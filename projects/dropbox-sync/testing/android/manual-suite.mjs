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
  const adapter = {
    async snapshot() {
      return { bytes: new Blob([current]), revision: String(revision), fingerprint: current };
    },
    async preview(bytes) {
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
    filename: () => 'manual-fixture.ards', adapter });
  const injector = createEnvironmentInjector(providers, app.injector);
  const service = injector.get(ManualBackupService);
  try {
    const state = await service.refreshPasswordState();
    if (state === 'not-configured') await service.setPassword(secret, secret);
    else await service.resetPassword(secret, secret, true);
    const prepared = await service.prepare();
    const { bytes } = await fixture.preparedBytes({ id: prepared.id });
    const stored = new File([Uint8Array.from(atob(bytes), char => char.charCodeAt(0))], 'manual-fixture.ards');
    if (await (await openBackup(stored, 8192, secret)).text() !== original) throw Error('Native-to-browser manual payload');
    const browserBackup = await encodeBackup(new Blob([imported]), 8192, 8192, secret, true);
    const review = await service.preview(new File([browserBackup], 'browser.ards'));
    await service.restore(review.id, 'replace', true);
    if (current !== imported) throw Error('Browser-to-native manual transaction');
    await service.changePassword(secret, next, next);
    const historical = await service.preview(stored, secret);
    await service.restore(historical.id, 'replace', true);
    if (current !== original) throw Error('Native historical manual restore transaction');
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
    if (await service.refreshPasswordState() !== 'configured') throw Error('Manual credential did not persist');
  } finally {
    injector.destroy();
  }
}
