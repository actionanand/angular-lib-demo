export interface SyncSnapshot {
  /** Host transaction revision. Never reuse it after a write. */
  readonly revision: string;
  /** Stable logical identity, independent from encryption and serialization. */
  readonly fingerprint: string;
  readonly bytes: Blob;
}

export interface RestoreReview {
  readonly summary: string;
  readonly details?: readonly string[];
  readonly canMerge?: boolean;
  readonly canReplace?: boolean;
}

export interface DropboxDataAdapter {
  snapshot(signal: AbortSignal): Promise<SyncSnapshot>;
  /** Decode and validate the application schema and capacity before returning a review. */
  preview(bytes: Blob, signal: AbortSignal): Promise<RestoreReview>;
  /** Compare expectedRevision inside the same transaction that writes restored data. */
  applyRestore(bytes: Blob, mode: 'replace' | 'merge', expectedRevision: string,
    signal: AbortSignal): Promise<void>;
}

export type SyncTheme = 'host' | 'system' | 'light' | 'dark';

export interface SyncSchedule {
  readonly frequency: 'off' | 'manual' | 'daily' | 'weekly';
  readonly time: string;
  /** ISO day, Monday=1, Sunday=7. */
  readonly weekday: number;
  readonly network: 'connected' | 'metered' | 'unmetered' | 'wifi';
}

export interface DropboxSyncConfig {
  readonly appName: string;
  readonly appKey?: string;
  readonly namespace: string;
  readonly directory: string;
  readonly prefix: string;
  readonly extension?: string;
  readonly redirectUri?: string;
  readonly enabled?: boolean;
  readonly passwordProtection?: boolean;
  readonly passwordPolicy?: BackupPasswordPolicy;
  readonly maximumBytes?: number;
  /** Enables ARGZ or encrypted ARDS v3 for new backups. Defaults to true. */
  readonly compressionEnabled?: boolean;
  /** Maximum application payload size after decompression. */
  readonly maxDecodedBackupBytes?: number;
  readonly retentionCount?: number;
  readonly retentionScope?: 'owned-only' | 'managed-directory';
  readonly showAndroidSizeSettings?: boolean;
  readonly showAndroidRetentionSettings?: boolean;
  readonly initialSchedule?: SyncSchedule;
  readonly adapter: DropboxDataAdapter;
  readonly theme?: SyncTheme;
  readonly hostTheme?: () => Exclude<SyncTheme, 'host'>;
}

/** The Android application supplies the dataset, including its restore authorization. */
export type NativeDropboxSyncConfig = Omit<DropboxSyncConfig, 'adapter'> & {
  readonly nativeOnly: true;
};

export interface DropboxOperationState {
  readonly platform: 'browser' | 'android';
  readonly id: string;
  readonly type: string;
  readonly status: string;
  readonly stage: string;
  readonly bytes: number | null;
  readonly total: number | null;
  readonly active: boolean;
  readonly background: boolean;
  readonly minimized: boolean;
  readonly canCancel: boolean;
  readonly remainingForegroundWaitMillis?: number | null;
  readonly retryAfterMillis?: number | null;
  readonly error?: string | null;
}

export interface BackupPasswordPolicy {
  readonly minimumLength?: number;
  readonly maximumLength?: number;
  readonly requireUppercase?: boolean;
  readonly requireLowercase?: boolean;
  readonly requireNumber?: boolean;
  readonly requireSpecialCharacter?: boolean;
  readonly rejectWeakPasswords?: boolean;
  readonly weakTerms?: readonly string[];
}

export type PasswordRule = 'length' | 'uppercase' | 'lowercase' | 'number' | 'special' | 'weak';

export function passwordFailures(password: string, policy: BackupPasswordPolicy = {}): PasswordRule[] {
  const failures: PasswordRule[] = [];
  const length = Array.from(password).length;
  if (length < (policy.minimumLength ?? 12) || length > (policy.maximumLength ?? 1024)
      || /\p{Surrogate}/u.test(password)) failures.push('length');
  if (policy.requireUppercase && !/\p{Lu}/u.test(password)) failures.push('uppercase');
  if (policy.requireLowercase && !/\p{Ll}/u.test(password)) failures.push('lowercase');
  if (policy.requireNumber && !/\p{N}/u.test(password)) failures.push('number');
  if (policy.requireSpecialCharacter && !/[\p{P}\p{S}]/u.test(password)) failures.push('special');
  const normalized = password.toLowerCase();
  if ((policy.rejectWeakPasswords ?? true)
      && ['password', '123456789', 'qwerty', ...(policy.weakTerms ?? [])]
        .some(term => term.length > 0 && normalized.includes(term.toLowerCase()))) failures.push('weak');
  return failures;
}

export interface DropboxAccount { readonly id: string; readonly name: string; }

export interface BackupEntry {
  readonly id: string;
  readonly revision: string;
  readonly path: string;
  readonly size: number;
  readonly contentHash: string;
  readonly modifiedAt: string;
}

export type SyncErrorCode = 'configuration' | 'disconnected' | 'authorization' | 'authorization-cancelled'
  | 'network' | 'rate-limited' | 'permission' | 'provider' | 'too-large' | 'invalid-backup' | 'unsupported-encryption'
  | 'password-required' | 'password-policy' | 'wrong-password' | 'conflict' | 'local-changed' | 'cancelled' | 'busy'
  | 'unsupported-platform' | 'pending-upload';

export class DropboxSyncError extends Error {
  constructor(readonly code: SyncErrorCode, readonly retryAfterMillis?: number) {
    super(code);
    this.name = 'DropboxSyncError';
  }
}

/** Transport boundary. Implementations must never perform an unconditional replacement. */
export interface DropboxTransport {
  /** Drops local authorization state when host access is revoked. */
  clearLocalAuthorization?(): void;
  connect(signal: AbortSignal): Promise<void>;
  account(signal: AbortSignal): Promise<DropboxAccount | null>;
  disconnect(signal: AbortSignal): Promise<void>;
  list(directory: string, signal: AbortSignal): Promise<readonly BackupEntry[]>;
  create(path: string, bytes: Blob, signal: AbortSignal): Promise<BackupEntry>;
  download(file: BackupEntry, maximumBytes: number, signal: AbortSignal): Promise<Blob>;
}
