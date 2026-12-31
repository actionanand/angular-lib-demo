import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, InjectionToken, Provider, computed, inject, signal } from '@angular/core';
import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import {
  BACKUP_DATASET_GATE, BackupActivity, BackupDataAdapter, BackupPasswordPolicy, DropboxSyncError, INITIAL_BACKUP_HOST_ACCESS, RestoreReview,
  browserLimit, encodeBackup, isProtectedBackup, openBackup, passwordFailures,
} from '@ng-ar/backup-core';

export interface ManualBackupConfig {
  readonly appName: string;
  readonly namespace: string;
  readonly adapter: BackupDataAdapter;
  readonly prefix?: string;
  readonly extension?: string;
  /** Restrict restore to the listed filename extensions, case-insensitively. */
  readonly restoreExtensions?: readonly string[];
  /** Require authenticated ARDS backups on restore, independent of the write policy. */
  readonly requireEncryptedRestore?: boolean;
  readonly legacyExtensions?: readonly string[];
  readonly legacyDecode?: (file: File, password: string | undefined, signal: AbortSignal) => Promise<Blob | undefined>;
  readonly filename?: (date: Date) => string;
  readonly compressionEnabled?: boolean;
  readonly passwordProtection?: boolean;
  readonly passwordPolicy?: BackupPasswordPolicy;
  readonly maximumBytes?: number;
  readonly maxDecodedBackupBytes?: number;
  /** Use bounded native file transfer on Android. Browser and byte-array limits are independent. */
  readonly nativeFiles?: { readonly maximumBytes?: number; readonly maxDecodedBackupBytes?: number };
  readonly saveEnabled?: boolean;
  readonly shareEnabled?: boolean;
  /** A trusted integration may temporarily block access to this dataset. */
  readonly datasetBusy?: () => boolean;
}

export interface PreparedManualBackup {
  readonly id: string;
  readonly filename: string;
  readonly size: number;
  readonly encrypted: boolean;
  readonly compressed: boolean;
}

export type ManualDelivery = 'saved' | 'download-started' | 'share-opened' | 'cancelled';
export type ManualSaveStage = 'waiting' | 'selected' | 'writing' | 'committed' | 'failed' | 'cancelled';
type SaveProgress = { readonly requestId: string; readonly stage: ManualSaveStage };
type NativeAccess = { namespace: string; authorization: string; requireEncryptedRestore?: boolean };
type NativeFileReference = { id: string; size: number };
export interface NativeManualSelection {
  readonly name: string;
  readonly size: number;
}
export class ManualBackupStorageError extends Error {
  constructor(readonly code: 'document-permission' | 'file-missing' | 'storage') { super(code); }
}
export type ManualPasswordState = 'not-configured' | 'configured' | 'unavailable';
export type ManualBiometricAvailability = 'HIDDEN' | 'DISABLED' | 'UNAVAILABLE' | 'BUSY' | 'AVAILABLE';
export type ManualRestoreReview = RestoreReview & { readonly id: string; readonly filename: string };
interface BiometricObservation {
  readonly id: string;
  readonly access: NativeAccess;
  readonly listener: Promise<PluginListenerHandle>;
  initial?: Promise<void>;
  request: number;
  events: number;
  sampled: boolean;
}

interface NativeConfiguration extends NativeAccess {
  maximumBytes: number;
  maxDecodedBackupBytes: number;
  compressionEnabled: boolean;
  passwordProtection: boolean;
  passwordPolicy: BackupPasswordPolicy;
  restoreExtensions?: readonly string[];
}

interface NativeManualPlugin {
  bindAuthorization(options: { namespace: string; requireEncryptedRestore?: boolean }):
    Promise<{ authorization: string; requireEncryptedRestore?: boolean }>;
  revokeAuthorization(options: NativeAccess): Promise<void>;
  verifyAuthorization(options: NativeAccess): Promise<void>;
  addListener(event: 'saveProgress', listener: (progress: SaveProgress) => void): Promise<PluginListenerHandle>;
  addListener(event: 'manualBiometricAvailability', listener: (event: NativeAccess & {
    observationId: string; status: ManualBiometricAvailability }) => void):
    Promise<PluginListenerHandle>;
  addListener(event: 'manualBiometricProofRetired', listener: (event: NativeAccess & { requestId: string; id: string }) => void):
    Promise<PluginListenerHandle>;
  passwordState(options: NativeConfiguration): Promise<{ state: ManualPasswordState }>;
  password(options: NativeConfiguration & { action: 'create' | 'change' | 'reset'; password: string;
    confirmation: string; current?: string; consent?: true; biometricProof?: string }): Promise<void>;
  biometricAvailability(options: NativeConfiguration & { observationId: string }): Promise<{ status: ManualBiometricAvailability }>;
  stopBiometricAvailability(options: NativeAccess & { observationId: string }): Promise<void>;
  authenticateBiometricReset(options: NativeConfiguration & { requestId: string; title: string; cancel: string }): Promise<{ id: string }>;
  releaseBiometricProof(options: NativeAccess & { id: string }): Promise<void>;
  prepare(options: NativeConfiguration & { bytes: string; filename: string }): Promise<{ id: string; size: number }>;
  decode(options: NativeConfiguration & { bytes: string; password?: string; filename?: string }): Promise<{ bytes: string }>;
  pick(options: NativeConfiguration & { requestId: string; fileBacked?: boolean }):
    Promise<{ bytes?: string; filename?: string; id?: string; size?: number }>;
  beginFile(options: NativeConfiguration & { size: number; restore: boolean; filename?: string }): Promise<{ id: string }>;
  appendFile(options: NativeAccess & { id: string; requestId: string; offset: number; bytes: string }): Promise<void>;
  prepareFile(options: NativeConfiguration & { id: string; requestId: string; filename: string }): Promise<NativeFileReference>;
  decodeFile(options: NativeConfiguration & { id: string; requestId: string; password?: string }): Promise<NativeFileReference>;
  readFileChunk(options: NativeAccess & { id: string; offset: number; selection?: boolean }): Promise<{ bytes: string }>;
  cancelFileOperation(options: NativeAccess & { requestId: string }): Promise<void>;
  save(options: NativeAccess & { id: string; requestId: string }): Promise<{ delivery: ManualDelivery }>;
  cancelDocument(options: NativeAccess & { requestId: string }): Promise<{ accepted: boolean }>;
  share(options: NativeAccess & { id: string }): Promise<{ delivery: ManualDelivery }>;
  release(options: { namespace: string; id: string; authorization?: string }): Promise<void>;
}

interface FileSaveWindow extends Window {
  showSaveFilePicker?(options: { suggestedName: string }): Promise<{
    readonly name: string;
    createWritable(): Promise<{ write(file: Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> }>;
  }>;
}

const native = registerPlugin<NativeManualPlugin>('NgArManualBackup');
const nativeChunkBytes = 192 * 1024;
const nativeFileMaximum = 1024 ** 3;
const defaultNativeFileLimit = 256 * 1024 ** 2;
const MANUAL_CONFIG = new InjectionToken<ManualBackupConfig>('Manual backup configuration');

export function provideManualBackup(config: ManualBackupConfig | (() => ManualBackupConfig)): Provider[] {
  return [{ provide: MANUAL_CONFIG, useFactory: typeof config === 'function' ? config : () => config }, ManualBackupService];
}

@Injectable()
export class ManualBackupService {
  readonly config = inject(MANUAL_CONFIG);
  private readonly document = inject(DOCUMENT);
  private readonly gate = inject(BACKUP_DATASET_GATE);
  private readonly preparedState = signal<PreparedManualBackup | null>(null);
  private readonly reviewState = signal<ManualRestoreReview | null>(null);
  private readonly operationState = signal<{ id: string; type: string; canCancel: boolean } | null>(null);
  private readonly activityState = signal<BackupActivity | null>(null);
  readonly activity = this.activityState.asReadonly();
  private readonly accessState = signal(inject(INITIAL_BACKUP_HOST_ACCESS, { optional: true }) ?? true);
  private readonly generation = signal(0);
  private readonly nativeAccess = signal<NativeAccess | null>(null);
  private readonly bindingState = signal(false);
  private readonly bindingFailure = signal<'failed' | 'denied' | 'configuration'>('failed');
  private readonly saveProgressState = signal<SaveProgress | null>(null);
  private readonly transferProgressState = signal<{ bytes: number; total: number } | null>(null);
  readonly transferProgress = this.transferProgressState.asReadonly();
  private readonly restoreResultState = signal<{ id: string; outcome: 'restored' | 'failed' } | null>(null);
  private readonly passwordState = signal<ManualPasswordState>('not-configured');
  private readonly biometricState = signal<ManualBiometricAvailability>('HIDDEN');
  readonly biometricAvailability = this.biometricState.asReadonly();
  private biometricObservation?: BiometricObservation;
  private readonly pendingBiometric = signal<(NativeAccess & { id: string }) | undefined>(undefined);
  readonly biometricResetVerified = computed(() => !!this.pendingBiometric());
  private biometricAttempt?: { listener: Promise<PluginListenerHandle> };
  readonly prepared = this.preparedState.asReadonly();
  readonly review = this.reviewState.asReadonly();
  readonly operation = this.operationState.asReadonly();
  readonly hostAccess = this.accessState.asReadonly();
  readonly accessGeneration = this.generation.asReadonly();
  readonly authorizationPending = this.bindingState.asReadonly();
  readonly saveProgress = this.saveProgressState.asReadonly();
  readonly restoreResult = this.restoreResultState.asReadonly();
  readonly datasetBusy = computed(() => this.gate.busy(this.config.adapter) || !!this.config.datasetBusy?.());
  readonly credentialState = this.passwordState.asReadonly();
  readonly platform = !this.document.defaultView ? 'server' : Capacitor.getPlatform();
  readonly authorizationStatus = computed(() => {
    if (!this.hostAccess()) return 'locked';
    if (this.platform === 'web') return 'ready';
    if (!this.supportsNativeAuthorization()) return 'unsupported';
    if (this.nativeAccess()) return 'ready';
    if (this.bindingState()) return 'checking';
    return this.bindingFailure() === 'denied' ? 'denied' : 'failed';
  });
  readonly authorizationReady = computed(() => this.authorizationStatus() === 'ready');
  readonly passwordProtection = this.config.passwordProtection ?? true;
  readonly compressionEnabled = this.config.compressionEnabled ?? true;
  private readonly storedLimit = this.limit(this.config.maximumBytes);
  private readonly decodedLimit = this.limit(this.config.maxDecodedBackupBytes);
  private readonly nativeStoredLimit = this.fileLimit(this.config.nativeFiles?.maximumBytes);
  private readonly nativeDecodedLimit = this.fileLimit(this.config.nativeFiles?.maxDecodedBackupBytes);
  private readonly restoreExtensions = normalizeRestoreExtensions(this.config.restoreExtensions);
  private readonly extension = (this.config.extension ??
    (this.restoreExtensions?.includes('ards') ? 'ards' : this.restoreExtensions?.[0] ?? 'ards')).replace(/^\./, '');
  private readonly prefix = this.config.prefix ?? 'Backup';
  readonly restoreFileAccept = this.restoreExtensions?.map(extension => '.' + extension).join(',') ?? '';
  private credential?: string;
  private preparation = 0;
  private preparedGeneration?: number;
  private selectionGeneration = 0;
  private controller?: AbortController;
  private binding?: Promise<void>;
  private bindingGeneration?: number;
  private documentAccess?: NativeAccess;
  private preparedFile?: File;
  private readonly nativeSelections = new WeakMap<NativeManualSelection, NativeAccess & NativeFileReference>();
  private selectedFile?: { file: File | NativeManualSelection; generation: number };
  #reviewed?: { id: string; bytes: Blob; revision: string; generation: number; encryptedRestoreVerified: boolean };

  constructor() {
    if (!/^[\w-]{1,64}$/.test(this.config.namespace) || !/^[\w-]+$/.test(this.prefix) || !/^[a-z0-9]{1,16}$/i.test(this.extension)) {
      throw new DropboxSyncError('configuration');
    }
    inject(DestroyRef).onDestroy(() => this.setHostAccess(false));
    if (this.hostAccess()) this.beginNativeAuthorization();
  }

  setHostAccess(allowed: boolean): void {
    const previous = this.hostAccess();
    this.accessState.set(allowed);
    if (allowed) {
      if (!previous) this.beginNativeAuthorization();
      return;
    }
    this.generation.update(value => value + 1);
    const access = this.nativeAccess();
    this.nativeAccess.set(null);
    this.bindingState.set(false);
    this.bindingFailure.set('failed');
    this.stopBiometricAvailability();
    this.dismissBiometricReset();
    const operation = this.operation();
    if (operation?.canCancel) void this.cancelOperation(operation.id);
    if (access) void native.revokeAuthorization(access).catch(() => undefined);
    this.saveProgressState.set(null);
    this.transferProgressState.set(null);
    this.restoreResultState.set(null);
    this.credential = undefined;
    this.passwordState.set('not-configured');
    this.discardPrepared();
    this.dismissRestore();
  }

  async cancelOperation(id: string): Promise<boolean> {
    const operation = this.operation();
    if (!operation?.canCancel || operation.id !== id) return false;
    const access = this.documentAccess;
    if (access && (operation.type === 'select' || operation.type === 'save')) {
      const controller = this.controller;
      const { accepted } = await native.cancelDocument({ ...access, requestId: id }).catch(() => ({ accepted: false }));
      if (accepted && operation.type === 'select') controller?.abort();
      return accepted;
    }
    this.controller?.abort();
    if (operation.type === 'biometric' || (this.config.nativeFiles && (operation.type === 'prepare' || operation.type === 'preview'))) {
      const access = this.nativeAccess();
      if (access) void native.cancelFileOperation({ ...access, requestId: id }).catch(() => undefined);
    }
    return true;
  }

  /** Wait for the current authorization handshake before starting native work. */
  async whenAuthorizationReady(): Promise<void> {
    const generation = this.generation();
    await this.binding;
    this.assertAccess(generation);
    if (!this.authorizationReady()) this.requireNativeAccess();
  }

  /** Explicitly retry a failed binding without changing host access or starting sensitive work. */
  async retryNativeAuthorization(): Promise<boolean> {
    if (!this.hostAccess() || !this.supportsNativeAuthorization() || this.nativeAccess()) return false;
    const generation = this.generation();
    this.beginNativeAuthorization();
    await this.binding;
    return generation === this.generation() && this.authorizationReady();
  }

  acknowledgeRestore(id: string): void {
    if (this.restoreResult()?.id === id) this.restoreResultState.set(null);
  }

  private supportsNativeAuthorization(): boolean {
    return this.platform === 'android' && Capacitor.isPluginAvailable('NgArManualBackup');
  }

  private beginNativeAuthorization(): void {
    if (!this.supportsNativeAuthorization()) return;
    const generation = this.generation();
    if (this.binding && this.bindingGeneration === generation) return;
    const namespace = this.config.namespace;
    this.bindingState.set(true);
    const previous = this.binding;
    const current = () => this.hostAccess() && generation === this.generation();
    this.bindingGeneration = generation;
    this.binding = (async () => {
      await previous;
      if (!current()) return;
      try {
        const requireEncrypted = this.config.requireEncryptedRestore === true;
        const binding = await this.nativeCall(() => native.bindAuthorization(
          requireEncrypted ? { namespace, requireEncryptedRestore: true } : { namespace }));
        const access: NativeAccess = { namespace, authorization: binding.authorization,
          ...(binding.requireEncryptedRestore === true ? { requireEncryptedRestore: true } : {}) };
        if (!current() || (this.config.requireEncryptedRestore === true && binding.requireEncryptedRestore !== true)) {
          await native.revokeAuthorization(access).catch(() => undefined);
          if (current()) throw new DropboxSyncError('configuration');
        } else this.nativeAccess.set(access);
      } catch (error) {
        if (current()) {
          const code = error instanceof DropboxSyncError ? error.code : undefined;
          this.bindingFailure.set(code === 'permission' ? 'denied' : code === 'configuration' ? 'configuration' : 'failed');
        }
      }
    })().finally(() => {
      if (this.bindingGeneration === generation) {
        this.binding = undefined;
        this.bindingGeneration = undefined;
        this.bindingState.set(false);
      }
    });
  }

  async refreshPasswordState(): Promise<ManualPasswordState> {
    this.assertAccess();
    const generation = this.generation();
    const access = this.platform === 'android' ? this.requireNativeAccess() : undefined;
    try {
      const state = access ? (await this.nativeCall(() => native.passwordState(this.nativeOptions(access)))).state
        : this.credential ? 'configured' : 'not-configured';
      this.assertAccess(generation);
      this.passwordState.set(state);
      return state;
    } finally { if (access) this.refreshObservedBiometrics(access); }
  }

  validatePassword(password: string) {
    return passwordFailures(password, this.config.passwordPolicy);
  }

  setPassword(password: string, confirmation: string): Promise<void> {
    return this.updatePassword('create', password, confirmation);
  }

  changePassword(current: string, password: string, confirmation: string): Promise<void> {
    return this.updatePassword('change', password, confirmation, current);
  }

  resetPassword(password: string, confirmation: string, consent: true): Promise<void> {
    if (consent !== true) return Promise.reject(new DropboxSyncError('permission'));
    return this.updatePassword('reset', password, confirmation);
  }

  async observeBiometricAvailability(): Promise<void> {
    const access = this.nativeAccess();
    if (!access) return;
    if (this.biometricObservation?.access === access) {
      return this.biometricObservation.initial ?? this.sampleBiometrics(this.biometricObservation);
    }
    const id = crypto.randomUUID();
    const listener = native.addListener('manualBiometricAvailability', event => {
      const observation = this.biometricObservation;
      if (observation?.id !== id || event.observationId !== id || this.nativeAccess() !== access ||
          event.authorization !== access.authorization || event.namespace !== access.namespace) return;
      observation.events++;
      this.biometricState.set(event.status);
    });
    const observation: BiometricObservation = { id, access, listener, request: 0, events: 0, sampled: false };
    this.biometricObservation = observation;
    observation.initial = this.sampleBiometrics(observation).finally(() => { observation.initial = undefined; });
    return observation.initial;
  }

  private refreshObservedBiometrics(access: NativeAccess): void {
    const observation = this.biometricObservation;
    if (observation?.access === access && observation.sampled) void this.sampleBiometrics(observation);
  }

  private async sampleBiometrics(observation: BiometricObservation): Promise<void> {
    const { access, id } = observation;
    const request = ++observation.request;
    const current = () => this.biometricObservation === observation && this.nativeAccess() === access && observation.request === request;
    try {
      await observation.listener;
      if (!current()) return;
      observation.sampled = true;
      const events = observation.events;
      const { status } = await native.biometricAvailability({ ...this.nativeOptions(access), observationId: id });
      if (current() && observation.events === events) this.biometricState.set(status);
    } catch {
      if (current()) this.stopBiometricAvailability();
    }
  }

  stopBiometricAvailability(): void {
    const observation = this.biometricObservation;
    this.biometricObservation = undefined;
    if (observation) {
      void observation.listener.then(handle => handle.remove()).catch(() => undefined);
      if (observation.sampled) void Promise.resolve().then(() => native.stopBiometricAvailability({
        ...observation.access, observationId: observation.id,
      })).catch(() => undefined);
    }
    this.biometricState.set('HIDDEN');
  }

  authenticateBiometricReset(title: string, cancel: string): Promise<void> {
    return this.run('biometric', async (signal, generation, requestId, access) => {
      if (!access || this.biometricAvailability() !== 'AVAILABLE') throw new DropboxSyncError('permission');
      this.dismissBiometricReset();
      const listener = native.addListener('manualBiometricProofRetired', event => {
        if (this.biometricAttempt !== attempt || this.nativeAccess() !== access || event.namespace !== access.namespace ||
            event.authorization !== access.authorization || event.requestId !== requestId ||
            (this.pendingBiometric() && this.pendingBiometric()?.id !== event.id)) return;
        this.clearBiometricAttempt();
      });
      const attempt = { listener };
      this.biometricAttempt = attempt;
      const ownsAttempt = () => !signal.aborted && this.generation() === generation && this.biometricAttempt === attempt;
      try {
        await listener;
        if (!ownsAttempt()) throw new DropboxSyncError('cancelled');
        const { id } = await this.nativeCall(() => native.authenticateBiometricReset({ ...this.nativeOptions(access), requestId, title, cancel }));
        if (!ownsAttempt()) {
          void native.releaseBiometricProof({ ...access, id }).catch(() => undefined);
          throw new DropboxSyncError('cancelled');
        }
        this.pendingBiometric.set({ ...access, id });
      } catch (error) {
        if (this.biometricAttempt === attempt) this.clearBiometricAttempt();
        throw error;
      }
    });
  }

  dismissBiometricReset(): void {
    const proof = this.pendingBiometric();
    this.clearBiometricAttempt();
    if (proof) void native.releaseBiometricProof(proof).catch(() => undefined);
  }

  private clearBiometricAttempt(): void {
    const attempt = this.biometricAttempt;
    this.biometricAttempt = undefined;
    this.pendingBiometric.set(undefined);
    if (attempt) void attempt.listener.then(handle => handle.remove()).catch(() => undefined);
  }

  resetPasswordWithBiometrics(password: string, confirmation: string, consent: true): Promise<void> {
    const proof = this.pendingBiometric();
    if (consent !== true || !proof || this.nativeAccess()?.authorization !== proof.authorization) {
      return Promise.reject(new DropboxSyncError('permission'));
    }
    if (this.controller) return Promise.reject(new DropboxSyncError('busy'));
    return this.updatePassword('reset', password, confirmation, undefined, proof.id).finally(() => {
      if (this.pendingBiometric() === proof) this.dismissBiometricReset();
    });
  }

  prepare(): Promise<PreparedManualBackup> {
    return this.run('prepare', async (signal, generation, requestId, access) => {
      this.discardPrepared();
      const preparation = this.preparation;
      if (this.platform === 'web' && this.passwordProtection && !this.credential) {
        throw new DropboxSyncError('password-required');
      }
      const now = new Date();
      const timestamp = now.toISOString().replace(/[:.]/g, '-');
      const filename = this.config.filename?.(now) ?? `${this.prefix}-${timestamp}.${this.extension}`;
      if (!isSafeBackupFilename(filename) || !this.allowsRestoreFilename(filename)) {
        throw new DropboxSyncError('configuration');
      }
      const snapshot = await this.config.adapter.snapshot(signal);
      signal.throwIfAborted();
      const fileBacked = !!access && !!this.config.nativeFiles;
      if (snapshot.bytes.size > (fileBacked ? this.nativeDecodedLimit : this.decodedLimit)) throw new DropboxSyncError('too-large');
      let id: string;
      let size: number;
      if (access) {
        let result: NativeFileReference;
        if (fileBacked) {
          const options = this.nativeFileOptions(access);
          const source = await this.stageNativeFile(options, requestId, snapshot.bytes, false, signal);
          try {
            signal.throwIfAborted();
            result = await this.nativeCall(() => native.prepareFile({ ...options, id: source, requestId, filename }));
          } finally { this.releaseNativeFile(access, source); }
        } else {
          const bytes = await toBase64(snapshot.bytes);
          signal.throwIfAborted();
          result = await this.nativeCall(() => native.prepare({ ...this.nativeOptions(access), bytes, filename }));
        }
        id = result.id;
        size = result.size;
        if (signal.aborted || generation !== this.generation() || preparation !== this.preparation) {
          void native.release({ namespace: this.config.namespace, id }).catch(() => undefined);
          throw new DropboxSyncError('cancelled');
        }
        this.assertAccess(generation);
      } else {
        const bytes = await encodeBackup(snapshot.bytes, this.storedLimit, this.decodedLimit,
          this.passwordProtection ? this.credential : undefined, this.compressionEnabled, signal, stage => this.activityState.set(stage));
        signal.throwIfAborted();
        this.assertAccess(generation);
        if (preparation !== this.preparation) throw new DropboxSyncError('cancelled');
        id = crypto.randomUUID();
        size = bytes.size;
        this.preparedFile = new File([bytes], filename, { type: 'application/octet-stream' });
      }
      const prepared = { id, filename, size, encrypted: this.passwordProtection, compressed: this.compressionEnabled };
      this.preparedGeneration = generation;
      this.preparedState.set(prepared);
      return prepared;
    });
  }

  discardPrepared(id = this.prepared()?.id): void {
    if (id === undefined) { this.preparation++; return; }
    if (!id || id !== this.prepared()?.id) return;
    this.preparation++;
    this.preparedGeneration = undefined;
    this.preparedState.set(null);
    this.preparedFile = undefined;
    if (this.platform === 'android') void native.release({ namespace: this.config.namespace, id }).catch(() => undefined);
  }

  canShare(): boolean {
    if (this.config.shareEnabled === false) return false;
    if (this.platform === 'android') return Capacitor.isPluginAvailable('NgArManualBackup');
    const navigator = this.document.defaultView?.navigator;
    return !!this.preparedFile && !!navigator?.share && navigator.canShare?.({ files: [this.preparedFile] }) === true;
  }

  save(id: string): Promise<ManualDelivery> {
    if (this.config.saveEnabled === false) return Promise.reject(new DropboxSyncError('permission'));
    return this.run('save', async (signal, generation, requestId, access) => {
      this.requirePrepared(id);
      if (access) {
        const update = (progress: SaveProgress) => {
          if (progress.requestId !== requestId || this.operation()?.id !== requestId) return;
          this.operationState.update(operation => operation && { ...operation,
            canCancel: progress.stage === 'waiting' || progress.stage === 'selected' });
          if (this.generation() === generation) this.saveProgressState.set(progress);
        };
        const listener = await native.addListener('saveProgress', update);
        try {
          signal.throwIfAborted();
          this.assertAccess(generation);
          this.documentAccess = access;
          update({ requestId, stage: 'waiting' });
          const { delivery } = await this.nativeCall(() => native.save({ ...access, id, requestId }));
          update({ requestId, stage: delivery === 'saved' ? 'committed' : 'cancelled' });
          return delivery;
        } catch (error) {
          update({ requestId, stage: error instanceof DropboxSyncError && error.code === 'cancelled' ? 'cancelled' : 'failed' });
          throw error;
        } finally { await listener.remove().catch(() => undefined); }
      }
      const browser: FileSaveWindow | null = this.document.defaultView;
      const file = this.preparedFile;
      if (!browser || !file) throw new DropboxSyncError('invalid-backup');
      signal.throwIfAborted();
      if (browser.showSaveFilePicker) {
        try {
          const handle = await browser.showSaveFilePicker({ suggestedName: file.name });
          this.assertAccess(generation);
          this.requirePrepared(id);
          this.checkRestoreFilename(handle.name);
          const output = await handle.createWritable();
          try {
            this.assertAccess(generation);
            this.requirePrepared(id);
            await output.write(file);
            this.assertAccess(generation);
            this.requirePrepared(id);
            await output.close();
          } catch (error) {
            await output.abort().catch(() => undefined);
            throw error;
          }
          return 'saved';
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
          if (!(error instanceof DOMException) || error.name !== 'NotSupportedError') throw this.documentError(error);
        }
      }
      this.assertAccess(generation);
      const url = URL.createObjectURL(file);
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = file.name;
      this.document.body.appendChild(anchor);
      try { anchor.click(); } finally {
        anchor.remove();
        browser.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      return 'download-started';
    });
  }

  share(id: string): Promise<ManualDelivery> {
    return this.run('share', async (_signal, _generation, _requestId, access) => {
      this.requirePrepared(id);
      if (!this.canShare()) throw new DropboxSyncError('unsupported-platform');
      if (access) return (await this.nativeCall(() => native.share({ ...access, id }))).delivery;
      try {
        await this.document.defaultView!.navigator.share({ files: [this.preparedFile!] });
        return 'share-opened';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
        throw this.documentError(error);
      }
    });
  }

  pickNativeFile(): Promise<File | undefined> {
    return this.run('select', async (signal, generation, requestId, access) => {
      if (!access) throw new DropboxSyncError('unsupported-platform');
      this.documentAccess = access;
      const picked = await this.nativeCall(() => native.pick({ ...this.nativeOptions(access), requestId }));
      signal.throwIfAborted();
      this.assertAccess(generation);
      if (picked.bytes === undefined) return undefined;
      this.checkRestoreFilename(picked.filename);
      return new File([fromBase64(picked.bytes)], picked.filename ?? 'Backup');
    });
  }

  pickNativeBackup(): Promise<File | NativeManualSelection | undefined> {
    if (!this.config.nativeFiles) return this.pickNativeFile();
    return this.run('select', async (signal, generation, requestId, access) => {
      if (!access) throw new DropboxSyncError('unsupported-platform');
      this.documentAccess = access;
      const result = await this.nativeCall(() => native.pick({ ...this.nativeFileOptions(access), requestId, fileBacked: true }));
      const { id, size } = result;
      if (id === undefined || size === undefined) return undefined;
      try {
        signal.throwIfAborted();
        this.assertAccess(generation);
        this.checkRestoreFilename(result.filename);
        const selection = Object.freeze({ name: result.filename ?? 'Backup', size });
        this.nativeSelections.set(selection, { ...access, id, size });
        return selection;
      } catch (error) {
        this.releaseNativeFile(access, id);
        throw error;
      }
    });
  }

  releaseNativeSelection(selection: File | NativeManualSelection): void {
    const source = this.nativeSelections.get(selection);
    if (!source) return;
    this.nativeSelections.delete(selection);
    this.releaseNativeFile(source, source.id);
  }

  preview(file: File | NativeManualSelection, password?: string): Promise<ManualRestoreReview> {
    return this.run('preview', async (signal, generation, requestId, access) => {
      if (this.selectedFile?.file === file) this.selectedFile = undefined;
      this.dismissRestore();
      const selection = this.selectionGeneration;
      const nativeSelection = this.nativeSelections.get(file);
      const fileBacked = !!access && !!this.config.nativeFiles;
      try {
        this.checkRestoreFilename(file.name);
        if (file.size > (fileBacked ? this.nativeStoredLimit : this.storedLimit)) throw new DropboxSyncError('too-large');
        if (!('slice' in file) && (!nativeSelection || !access || nativeSelection.authorization !== access.authorization)) {
          throw new DropboxSyncError('permission');
        }
        const requireEncrypted = this.config.requireEncryptedRestore === true || access?.requireEncryptedRestore === true;
        if (access && requireEncrypted && access.requireEncryptedRestore !== true) throw new DropboxSyncError('configuration');
        const assertCurrentPreview = () => {
          signal.throwIfAborted();
          this.assertAccess(generation);
          if (selection !== this.selectionGeneration) throw new DropboxSyncError('cancelled');
          this.assertRestorePolicy(requireEncrypted);
        };
        const ext = file.name.split('.').pop()?.toLowerCase();
        const legacy = !requireEncrypted && (this.config.legacyExtensions ?? [])
          .some(value => value.replace(/^\./, '').toLowerCase() === ext);
        let legacyFile = 'slice' in file ? file : undefined;
        if (!legacyFile && legacy && this.config.legacyDecode && nativeSelection) {
          legacyFile = new File([await this.readNativeFile(nativeSelection, nativeSelection, signal, true)], file.name);
        }
        const protectedFile = legacyFile && (!access || legacy) ? await isProtectedBackup(legacyFile) : false;
        let payload: Blob | undefined;
        if (!protectedFile && legacy && legacyFile && this.config.legacyDecode) {
          if (access) await this.nativeCall(() => native.verifyAuthorization(access));
          assertCurrentPreview();
          if (nativeSelection && this.nativeSelections.get(file) !== nativeSelection) throw new DropboxSyncError('cancelled');
          payload = await this.config.legacyDecode?.(legacyFile, password, signal);
        }
        if (!payload) {
          if (access && fileBacked) {
            const options = this.nativeFileOptions(access);
            const source = nativeSelection?.id ?? (legacyFile && await this.stageNativeFile(options, requestId, legacyFile, true, signal, file.name));
            if (!source) throw new DropboxSyncError('invalid-backup');
            try {
              signal.throwIfAborted();
              const decoded = await this.nativeCall(() => native.decodeFile({ ...options, id: source, requestId, password }));
              try { payload = await this.readNativeFile(options, decoded, signal); }
              finally { this.releaseNativeFile(access, decoded.id); }
            } finally { if (!nativeSelection) this.releaseNativeFile(access, source); }
          } else if (access && legacyFile) {
            const bytes = await toBase64(legacyFile);
            signal.throwIfAborted();
            const result = await this.nativeCall(() => native.decode({ ...this.nativeOptions(access), bytes, password, filename: file.name }));
            payload = new Blob([fromBase64(result.bytes)]);
          } else if (legacyFile) {
            payload = await openBackup(legacyFile, this.storedLimit, password ?? (protectedFile ? this.credential : undefined), requireEncrypted, signal, this.decodedLimit);
          }
        }
        if (!payload) throw new DropboxSyncError('invalid-backup');
        if (payload.size > (fileBacked ? this.nativeDecodedLimit : this.decodedLimit)) throw new DropboxSyncError('too-large');
        assertCurrentPreview();
        const snapshot = await this.config.adapter.snapshot(signal);
        assertCurrentPreview();
        const result = await this.config.adapter.preview(payload, signal);
        if (access) await this.nativeCall(() => native.verifyAuthorization(access));
        assertCurrentPreview();
        const id = crypto.randomUUID();
        this.#reviewed = { id, bytes: payload, revision: snapshot.revision, generation, encryptedRestoreVerified: requireEncrypted };
        const review = { ...result, id, filename: file.name };
        this.reviewState.set(review);
        return review;
      } catch (error) {
        if (selection === this.selectionGeneration && generation === this.generation() && !signal.aborted &&
            error instanceof DropboxSyncError && (error.code === 'password-required' || error.code === 'wrong-password')) {
          this.selectedFile = { file, generation };
        }
        throw error;
      } finally { if (this.selectedFile?.file !== file) this.releaseNativeSelection(file); }
    });
  }

  retryPreview(password: string): Promise<ManualRestoreReview> {
    const selected = this.selectedFile;
    return selected?.generation === this.generation() ? this.preview(selected.file, password) : Promise.reject(new DropboxSyncError('conflict'));
  }

  dismissRestore(id?: string): void {
    if (id !== undefined && this.#reviewed?.id !== id) return;
    this.selectionGeneration++;
    if (this.selectedFile) this.releaseNativeSelection(this.selectedFile.file);
    this.selectedFile = undefined;
    this.#reviewed = undefined;
    this.reviewState.set(null);
  }

  restore(id: string, mode: 'replace' | 'merge', consent: true): Promise<void> {
    return this.run('restore', async (signal, generation, operationId, access) => {
      const review = this.review();
      const ticket = this.#reviewed;
      if (consent !== true || (mode !== 'replace' && mode !== 'merge') || !review || ticket?.id !== id || ticket.generation !== generation ||
          (mode === 'replace' ? review.canReplace === false : review.canMerge !== true)) {
        throw new DropboxSyncError('conflict');
      }
      if (this.config.requireEncryptedRestore === true && !ticket.encryptedRestoreVerified) {
        this.dismissRestore();
        throw new DropboxSyncError('invalid-backup');
      }
      const current = await this.config.adapter.snapshot(signal);
      if (access) await this.nativeCall(() => native.verifyAuthorization(access));
      this.assertAccess(generation);
      signal.throwIfAborted();
      if (this.#reviewed !== ticket) throw new DropboxSyncError('cancelled');
      if (current.revision !== ticket.revision) {
        this.dismissRestore();
        throw new DropboxSyncError('local-changed');
      }
      this.dismissRestore();
      this.assertRestorePolicy(ticket.encryptedRestoreVerified);
      this.operationState.update(operation => operation ? { ...operation, canCancel: false } : null);
      let outcome: 'restored' | 'failed' = 'failed';
      try {
        await this.config.adapter.applyRestore(ticket.bytes, mode, ticket.revision, signal);
        outcome = 'restored';
        if (mode === 'replace' && generation === this.generation()) this.discardPrepared();
      } finally {
        if (generation === this.generation()) this.restoreResultState.set({ id: operationId, outcome });
      }
    });
  }

  private updatePassword(action: 'create' | 'change' | 'reset', password: string, confirmation: string,
    current?: string, biometricProof?: string): Promise<void> {
    return this.run('password', async (signal, generation, _id, access) => {
      if (password !== confirmation || this.validatePassword(password).length) throw new DropboxSyncError('password-policy');
      signal.throwIfAborted();
      if (access) {
        this.operationState.update(operation => operation ? { ...operation, canCancel: false } : null);
        await this.nativeCall(() => native.password({ ...this.nativeOptions(access), action, password, confirmation, current,
          consent: action === 'reset' ? true : undefined, biometricProof }));
      } else {
        if (action === 'create' && this.credential) throw new DropboxSyncError('conflict');
        if (action === 'change' && (!this.credential || this.credential !== current)) throw new DropboxSyncError('wrong-password');
        this.credential = password;
      }
      if (generation === this.generation() && this.hostAccess()) this.passwordState.set('configured');
    });
  }

  private requirePrepared(id: string): void {
    if (this.prepared()?.id !== id || this.preparedGeneration !== this.generation()) throw new DropboxSyncError('conflict');
  }

  private limit(value?: number): number {
    const limit = value ?? browserLimit;
    if (!Number.isSafeInteger(limit) || limit <= 0 || limit > browserLimit) throw new DropboxSyncError('configuration');
    return limit;
  }

  private fileLimit(value = defaultNativeFileLimit): number {
    if (!Number.isSafeInteger(value) || value <= 0 || value > nativeFileMaximum) throw new DropboxSyncError('configuration');
    return value;
  }

  private assertAccess(generation = this.generation()): void {
    if (!this.hostAccess() || generation !== this.generation()) throw new DropboxSyncError('permission');
    if (this.platform !== 'web' && (this.platform !== 'android' || !Capacitor.isPluginAvailable('NgArManualBackup'))) {
      throw new DropboxSyncError('unsupported-platform');
    }
  }

  private requireNativeAccess(): NativeAccess {
    const access = this.nativeAccess();
    if (!access) throw new DropboxSyncError(this.bindingFailure() === 'configuration' ? 'configuration' : 'permission');
    return access;
  }

  private async run<T>(type: string,
    work: (signal: AbortSignal, generation: number, id: string, access?: NativeAccess) => Promise<T>): Promise<T> {
    this.assertAccess();
    const access = this.platform === 'android' ? this.requireNativeAccess() : undefined;
    const usesDataset = type === 'prepare' || type === 'preview' || type === 'restore';
    if (this.controller || (usesDataset && this.datasetBusy())) throw new DropboxSyncError('busy');
    const release = usesDataset ? this.gate.acquire(this.config.adapter) : undefined;
    const controller = new AbortController();
    this.controller = controller;
    const id = crypto.randomUUID();
    const canCancel = type !== 'share' && (type !== 'save' || this.platform === 'android');
    this.operationState.set({ id, type, canCancel });
    try {
      return await work(controller.signal, this.generation(), id, access);
    } catch (error) {
      if (controller.signal.aborted) throw new DropboxSyncError('cancelled');
      throw error;
    } finally {
      this.controller = undefined;
      this.documentAccess = undefined;
      this.operationState.set(null);
      this.activityState.set(null);
      this.transferProgressState.set(null);
      release?.();
      if (access && (type === 'password' || type === 'prepare' || type === 'preview')) this.refreshObservedBiometrics(access);
    }
  }

  private documentError(error: unknown): unknown {
    if (!(error instanceof DOMException)) return error;
    if (error.name === 'NotFoundError') return new ManualBackupStorageError('file-missing');
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return new ManualBackupStorageError('document-permission');
    return new ManualBackupStorageError('storage');
  }

  private assertRestorePolicy(encryptedRestoreVerified: boolean): void {
    if (this.config.requireEncryptedRestore === true && !encryptedRestoreVerified) {
      throw new DropboxSyncError('invalid-backup');
    }
  }

  private checkRestoreFilename(name: string | undefined): void {
    if (!this.allowsRestoreFilename(name)) throw new DropboxSyncError('invalid-backup');
  }

  private allowsRestoreFilename(name: string | undefined): boolean {
    if (!this.restoreExtensions) return true;
    if (!name || !isSafeBackupFilename(name) || name.trim() !== name) return false;
    const dot = name.indexOf('.');
    return dot > 0 && !!name.slice(0, dot).trim() &&
      this.restoreExtensions.includes(name.slice(dot + 1).toLowerCase());
  }

  private nativeOptions(access: NativeAccess): NativeConfiguration {
    return { ...access, maximumBytes: this.storedLimit, maxDecodedBackupBytes: this.decodedLimit,
      compressionEnabled: this.compressionEnabled, passwordProtection: this.passwordProtection, passwordPolicy: this.config.passwordPolicy ?? {},
      ...(this.restoreExtensions ? { restoreExtensions: this.restoreExtensions } : {}) };
  }

  private nativeFileOptions(access: NativeAccess): NativeConfiguration {
    return { ...this.nativeOptions(access), maximumBytes: this.nativeStoredLimit, maxDecodedBackupBytes: this.nativeDecodedLimit };
  }

  private releaseNativeFile(access: NativeAccess, id: string): void {
    void native.release({ namespace: access.namespace, authorization: access.authorization, id }).catch(() => undefined);
  }

  private async stageNativeFile(options: NativeConfiguration, requestId: string, blob: Blob, restore: boolean,
    signal: AbortSignal, filename?: string): Promise<string> {
    signal.throwIfAborted();
    const { id } = await this.nativeCall(() => native.beginFile({ ...options, size: blob.size, restore, filename }));
    try {
      if (blob.size) this.transferProgressState.set({ bytes: 0, total: blob.size });
      for (let offset = 0; offset < blob.size; offset += nativeChunkBytes) {
        signal.throwIfAborted();
        const bytes = await toBase64(blob.slice(offset, offset + nativeChunkBytes));
        signal.throwIfAborted();
        await this.nativeCall(() => native.appendFile({ ...options, id, requestId, offset, bytes }));
        signal.throwIfAborted();
        this.transferProgressState.set({ bytes: Math.min(offset + nativeChunkBytes, blob.size), total: blob.size });
      }
      return id;
    } catch (error) {
      this.releaseNativeFile(options, id);
      throw error;
    } finally { this.transferProgressState.set(null); }
  }

  private async readNativeFile(access: NativeAccess, file: NativeFileReference, signal: AbortSignal, selection = false): Promise<Blob> {
    const limit = selection ? this.nativeStoredLimit : this.nativeDecodedLimit;
    if (!Number.isSafeInteger(file.size) || file.size < 0 || file.size > limit) throw new DropboxSyncError('too-large');
    const chunks: Blob[] = [];
    if (file.size) this.transferProgressState.set({ bytes: 0, total: file.size });
    for (let offset = 0; offset < file.size; offset += nativeChunkBytes) {
      signal.throwIfAborted();
      const { bytes } = await this.nativeCall(() => native.readFileChunk({ ...access, id: file.id, offset, selection }));
      signal.throwIfAborted();
      const block = fromBase64(bytes);
      if (block.length !== Math.min(nativeChunkBytes, file.size - offset)) throw new DropboxSyncError('invalid-backup');
      chunks.push(new Blob([block]));
      block.fill(0);
      this.transferProgressState.set({ bytes: offset + block.length, total: file.size });
    }
    this.transferProgressState.set(null);
    return new Blob(chunks);
  }

  private async nativeCall<T>(call: () => Promise<T>): Promise<T> {
    try { return await call(); } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
      switch (code) {
        case 'DOCUMENT_PERMISSION': throw new ManualBackupStorageError('document-permission');
        case 'FILE_MISSING': throw new ManualBackupStorageError('file-missing');
        case 'STORAGE': throw new ManualBackupStorageError('storage');
        case 'CANCELLED': throw new DropboxSyncError('cancelled');
        case 'SETUP_REQUIRED': case 'MISSING_PASSWORD': case 'PASSWORD_REQUIRED': throw new DropboxSyncError('password-required');
        case 'INCORRECT_PASSWORD_OR_TAMPERED': case 'CURRENT_PASSWORD_INCORRECT':
        case 'SAVED_PASSWORD_UNAVAILABLE': throw new DropboxSyncError('wrong-password');
        case 'PASSWORD_POLICY': case 'CONFIRMATION_MISMATCH': throw new DropboxSyncError('password-policy');
        case 'TOO_LARGE': throw new DropboxSyncError('too-large');
        case 'INVALID_BACKUP': throw new DropboxSyncError('invalid-backup');
        case 'INVALID_FILENAME': throw new DropboxSyncError('invalid-backup');
        case 'CONFIGURATION': throw new DropboxSyncError('configuration');
        case 'UNSUPPORTED_ENCRYPTION': case 'UNSUPPORTED_FORMAT': throw new DropboxSyncError('unsupported-encryption');
        case 'PERMISSION': case 'RESET_CONFIRMATION_REQUIRED': throw new DropboxSyncError('permission');
        case 'BUSY': throw new DropboxSyncError('busy');
        case 'CONFLICT': case 'ALREADY_CONFIGURED': throw new DropboxSyncError('conflict');
        default: throw new DropboxSyncError('provider');
      }
    }
  }
}

function isSafeBackupFilename(name: string): boolean {
  return !!name && name.length <= 180 &&
    !/[\/\\\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(name) && !/^\.+$/.test(name);
}

function normalizeRestoreExtensions(extensions: readonly string[] | undefined): readonly string[] | undefined {
  if (extensions === undefined) return undefined;
  if (!Array.isArray(extensions) || extensions.some(extension => typeof extension !== 'string')) {
    throw new DropboxSyncError('configuration');
  }
  const normalized = extensions.map(extension => extension.replace(/^\./, '').toLowerCase());
  if (!normalized.length || normalized.some(extension => !/^[a-z0-9]{1,16}$/.test(extension))) {
    throw new DropboxSyncError('configuration');
  }
  return Array.from(new Set(normalized));
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const blocks: string[] = [];
  try {
    for (let offset = 0; offset < bytes.length; offset += 24 * 1024) {
      blocks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 24 * 1024))));
    }
    return blocks.join('');
  } finally { bytes.fill(0); }
}

function fromBase64(encoded: string): Uint8Array<ArrayBuffer> {
  const data = atob(encoded);
  return Uint8Array.from(data, char => char.charCodeAt(0));
}
