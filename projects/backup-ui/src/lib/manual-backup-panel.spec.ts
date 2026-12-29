import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ManualBackupService, type ManualBiometricAvailability } from '@ng-ar/manual-backup';
import { expect, it, vi } from 'vitest';
import { ManualBackupPanel } from './manual-backup-panel';

it.each(['close', 'destroy'] as const)('retires a settings observation on %s while password state is pending', async action => {
  const biometricAvailability = signal<ManualBiometricAvailability>('BUSY');
  const refresh = Promise.withResolvers<'configured'>();
  const stopBiometricAvailability = vi.fn(() => biometricAvailability.set('HIDDEN'));
  TestBed.configureTestingModule({ providers: [{ provide: ManualBackupService, useValue: {
    config: {}, passwordProtection: true, authorizationReady: () => true, authorizationStatus: () => 'ready',
    hostAccess: () => true, accessGeneration: () => 0, datasetBusy: () => false, operation: () => null,
    restoreResult: () => null, credentialState: () => 'configured', biometricAvailability,
    observeBiometricAvailability: vi.fn(async () => undefined), refreshPasswordState: () => refresh.promise,
    stopBiometricAvailability, dismissBiometricReset: vi.fn(),
  } }] });
  const fixture = TestBed.createComponent(ManualBackupPanel);
  await fixture.whenStable();
  const panel = fixture.componentInstance;
  panel.settings();
  await fixture.whenStable();
  expect(panel.mode()).toBe('settings');
  expect(fixture.nativeElement.textContent).toContain('Biometric verification is temporarily busy.');
  if (action === 'close') panel.close();
  else fixture.destroy();
  refresh.resolve('configured');
  await refresh.promise;
  expect(stopBiometricAvailability).toHaveBeenCalledExactlyOnceWith();
  expect(panel.mode()).toBeNull();
});
