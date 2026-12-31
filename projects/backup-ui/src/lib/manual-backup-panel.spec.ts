import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ManualBackupService, type ManualBiometricAvailability } from '@ng-ar/manual-backup';
import { expect, it, vi } from 'vitest';
import { ManualBackupPanel } from './manual-backup-panel';

async function openSettings() {
  const biometricAvailability = signal<ManualBiometricAvailability>('BUSY');
  const biometricResetVerified = signal(false);
  const authenticateBiometricReset = vi.fn(async () => { biometricResetVerified.set(true); });
  const resetPasswordWithBiometrics = vi.fn(async () => undefined);
  const resetPassword = vi.fn(async () => undefined);
  let finishRefresh!: (state: 'configured') => void;
  const refresh = new Promise<'configured'>(resolve => { finishRefresh = resolve; });
  const stopBiometricAvailability = vi.fn(() => biometricAvailability.set('HIDDEN'));
  TestBed.configureTestingModule({ providers: [{ provide: ManualBackupService, useValue: {
    config: {}, passwordProtection: true, authorizationReady: () => true, authorizationStatus: () => 'ready',
    hostAccess: () => true, accessGeneration: () => 0, datasetBusy: () => false, operation: () => null,
    activity: () => null, transferProgress: () => null,
    restoreResult: () => null, credentialState: () => 'configured', biometricAvailability,
    biometricResetVerified, authenticateBiometricReset, resetPasswordWithBiometrics, resetPassword, validatePassword: () => [],
    observeBiometricAvailability: vi.fn(async () => undefined), refreshPasswordState: () => refresh,
    stopBiometricAvailability, dismissBiometricReset: vi.fn(),
  } }] });
  const fixture = TestBed.createComponent(ManualBackupPanel);
  await fixture.whenStable();
  const panel = fixture.componentInstance;
  panel.settings();
  await fixture.whenStable();
  expect(panel.mode()).toBe('settings');
  expect(fixture.nativeElement.textContent).toContain('Biometric verification is temporarily busy.');
  const host: HTMLElement = fixture.nativeElement;
  return { fixture, panel, host, refresh, finishRefresh, biometricAvailability, stopBiometricAvailability,
    biometricResetVerified, authenticateBiometricReset, resetPasswordWithBiometrics, resetPassword };
}

it.each(['close', 'destroy'] as const)('retires a settings observation on %s while password state is pending', async action => {
  const { fixture, panel, refresh, finishRefresh, stopBiometricAvailability } = await openSettings();
  if (action === 'close') panel.close();
  else fixture.destroy();
  finishRefresh('configured');
  await refresh;
  expect(stopBiometricAvailability).toHaveBeenCalledExactlyOnceWith();
  expect(panel.mode()).toBeNull();
});

it('keeps expired Manual verification in the biometric flow and allows a fresh prompt', async () => {
  const { fixture, host, panel, finishRefresh, biometricAvailability, biometricResetVerified,
    authenticateBiometricReset, resetPasswordWithBiometrics, resetPassword } = await openSettings();
  finishRefresh('configured');
  biometricAvailability.set('AVAILABLE');
  await fixture.whenStable();
  panel.beginBiometricReset();
  await fixture.whenStable();
  expect(panel.mode()).toBe('reset-biometric');
  expect(host.textContent).toContain('Verified. Confirm the new password');
  const password = 'Test willow meadow backup';
  panel.password.set(password);
  panel.confirmation.set(password);
  panel.consent.set(true);
  expect(panel.canSubmit()).toBe(true);
  biometricResetVerified.set(false);
  biometricAvailability.set('DISABLED');
  await fixture.whenStable();
  expect(host.textContent).not.toContain('Verified. Confirm the new password');
  expect(panel.canSubmit()).toBe(false);
  panel.submit();
  panel.beginBiometricReset();
  expect(authenticateBiometricReset).toHaveBeenCalledTimes(1);
  expect(resetPasswordWithBiometrics).not.toHaveBeenCalled();
  expect(resetPassword).not.toHaveBeenCalled();
  biometricAvailability.set('AVAILABLE');
  panel.beginBiometricReset();
  await fixture.whenStable();
  expect(authenticateBiometricReset).toHaveBeenCalledTimes(2);
  expect(panel.canSubmit()).toBe(true);
  panel.submit();
  await fixture.whenStable();
  expect(resetPasswordWithBiometrics).toHaveBeenCalledExactlyOnceWith(password, password, true);
  expect(resetPassword).not.toHaveBeenCalled();
});

it('enables the biometric reset button when the active observation reports AVAILABLE', async () => {
  const { fixture, host, finishRefresh, biometricAvailability } = await openSettings();
  const resetButton = () => Array.from(host.querySelectorAll('button'))
    .find(button => button.textContent?.trim() === 'Reset with biometrics');
  expect(resetButton()?.disabled).toBe(true);
  finishRefresh('configured');
  biometricAvailability.set('AVAILABLE');
  await fixture.whenStable();
  expect(resetButton()?.disabled).toBe(false);

  biometricAvailability.set('DISABLED');
  await fixture.whenStable();
  expect(resetButton()?.disabled).toBe(true);
  expect(host.textContent).toContain('Biometrics are disabled in the app.');

  biometricAvailability.set('UNAVAILABLE');
  await fixture.whenStable();
  expect(resetButton()?.disabled).toBe(true);
  expect(host.textContent).toContain('Biometric verification is unavailable.');

  biometricAvailability.set('HIDDEN');
  await fixture.whenStable();
  expect(resetButton()).toBeUndefined();
});
