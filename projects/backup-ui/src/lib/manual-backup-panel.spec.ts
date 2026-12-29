import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ManualBackupService, type ManualBiometricAvailability } from '@ng-ar/manual-backup';
import { expect, it, vi } from 'vitest';
import { ManualBackupPanel } from './manual-backup-panel';

async function openSettings() {
  const biometricAvailability = signal<ManualBiometricAvailability>('BUSY');
  let finishRefresh!: (state: 'configured') => void;
  const refresh = new Promise<'configured'>(resolve => { finishRefresh = resolve; });
  const stopBiometricAvailability = vi.fn(() => biometricAvailability.set('HIDDEN'));
  TestBed.configureTestingModule({ providers: [{ provide: ManualBackupService, useValue: {
    config: {}, passwordProtection: true, authorizationReady: () => true, authorizationStatus: () => 'ready',
    hostAccess: () => true, accessGeneration: () => 0, datasetBusy: () => false, operation: () => null,
    restoreResult: () => null, credentialState: () => 'configured', biometricAvailability,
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
  return { fixture, panel, host, refresh, finishRefresh, biometricAvailability, stopBiometricAvailability };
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
