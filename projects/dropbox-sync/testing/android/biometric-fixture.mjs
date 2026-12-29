import { createEnvironmentInjector } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { ManualBackupService, provideManualBackup } from '@ng-ar/manual-backup';

export function installBiometricFixture(app, sync) {
  const controls = registerPlugin('ManualSuiteFixture');
  const remote = registerPlugin('FixtureControls');
  const initial = 'Fixture violet brook stones';
  const manualNext = 'Fixture willow manual creek';
  const dropboxNext = 'Fixture apricot cloud meadow';
  const unavailable = async () => { throw Error('No payload needed for biometric fixture'); };
  const adapter = { snapshot: unavailable, preview: unavailable, applyRestore: unavailable };
  const injector = createEnvironmentInjector(provideManualBackup({ appName: 'Synthetic biometrics',
    namespace: 'manual-fixture', adapter }), app.injector);
  const manual = injector.get(ManualBackupService);
  let review;
  let proof;
  let dropboxVerified = false;
  let dropboxRequest;
  const remoteFiles = async () => (await remote.action({ action: 'list' })).files.length;
  async function setupStep(label, action) {
    try { return await action(); }
    catch (error) { throw Error(`${label}: ${error.code || error.name}`); }
  }

  window.fixtureBiometrics = {
    async setup() {
      await setupStep('Manual credential setup', async () => {
        await manual.whenAuthorizationReady();
        if (await manual.refreshPasswordState() === 'not-configured') await manual.setPassword(initial, initial);
      });
      await setupStep('Synthetic Dropbox connection', () => sync.connect());
      const manualSchedule = { ...sync.schedule(), frequency: 'manual' };
      await setupStep('Dropbox credential setup', async () => {
        await sync.setAndroidSchedule({ ...manualSchedule, frequency: 'off' });
        if (sync.passwordStatus() === 'NOT_CONFIGURED') await sync.setAndroidBackupPassword('create', initial, initial);
        await sync.setAndroidSchedule(manualSchedule);
      });
      await setupStep('Initial Dropbox backup', () => sync.createBackup());
      if (await remoteFiles() === 0) throw Error('Missing verified cloud fixture backup');
      return true;
    },
    async availability(enabled) {
      await controls.setBiometricPreference({ enabled });
      await manual.observeBiometricAvailability();
      review = await sync.androidAction('reviewReset', {});
      return { manual: manual.biometricAvailability(), dropbox: review.biometric };
    },
    setPreference: enabled => controls.setBiometricPreference({ enabled }),
    manualVerified: () => manual.biometricResetVerified(),
    manualAvailability: () => manual.biometricAvailability(),
    dropboxVerified: () => dropboxVerified,
    authenticateManual: () => manual.authenticateBiometricReset('Verify manual fixture', 'Cancel'),
    verifyBiometricExpiry: scope => controls.verifyBiometricExpiry({ scope }),
    dismissManual: () => (manual.dismissBiometricReset(), true),
    cancelManual: () => manual.cancelOperation(manual.operation()?.id),
    async commitManual() {
      const oldCount = await remoteFiles();
      const results = await Promise.allSettled([manual.resetPasswordWithBiometrics(manualNext, manualNext, true),
        manual.resetPasswordWithBiometrics(manualNext, manualNext, true)]);
      if (results.filter(result => result.status === 'fulfilled').length !== 1 || await remoteFiles() !== oldCount) {
        throw Error('Manual biometric reset replay or cloud isolation failed');
      }
      await sync.setAndroidBackupPassword('unlock', initial);
      return true;
    },
    async authenticateDropbox() {
      const count = await remoteFiles();
      dropboxRequest?.abort();
      dropboxRequest = new AbortController();
      proof = await sync.authenticateAndroidBiometricReset(review.ticket, crypto.randomUUID(),
        'Verify Dropbox fixture', 'Cancel', dropboxRequest.signal, id => { if (proof === id) dropboxVerified = false; });
      dropboxVerified = true;
      if (await remoteFiles() !== count || sync.androidControls().resetPending) throw Error('Authentication initiated a cloud reset');
    },
    cancelDropbox() { dropboxRequest?.abort(); return true; },
    async rejectUnverifiedDropboxProof(retired = false) {
      if (retired && (!proof || dropboxVerified)) throw Error('Missing retired Dropbox fixture proof');
      const files = await remote.action({ action: 'list' });
      try {
        await sync.androidAction('confirmReset', { ticket: review.ticket, consent: true,
          biometricProof: retired ? proof : crypto.randomUUID(), password: dropboxNext, confirmation: dropboxNext });
        throw Error('Dropbox accepted an unverified biometric proof');
      } catch (error) { if (error.code !== 'conflict') throw error; }
      const after = await remote.action({ action: 'list' });
      if (sync.androidControls().resetPending || JSON.stringify(files) !== JSON.stringify(after)) {
        throw Error('Rejecting an unverified proof changed the reset state or listing');
      }
      await sync.setAndroidBackupPassword('unlock', initial);
      return true;
    },
    async commitDropbox(consent) {
      const result = await sync.androidAction('confirmReset', { ticket: review.ticket, biometricProof: proof,
        password: dropboxNext, confirmation: dropboxNext, consent });
      if (!result.recovery || sync.androidControls().resetPending) throw Error('Missing verified cloud reset result');
      await manual.changePassword(manualNext, initial, initial);
      return true;
    },
    async revokeManual() {
      await controls.replaceAuthorization({ allow: false });
      manual.setHostAccess(false);
      await controls.replaceAuthorization({ allow: true });
      manual.setHostAccess(true);
      await manual.whenAuthorizationReady();
      return true;
    },
    tryManualCommit: () => manual.resetPasswordWithBiometrics(manualNext, manualNext, true),
  };
}
