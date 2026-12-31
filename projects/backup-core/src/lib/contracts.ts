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

export interface BackupDataAdapter {
  snapshot(signal: AbortSignal): Promise<SyncSnapshot>;
  /** Decode and validate the application schema and capacity before returning a review. */
  preview(bytes: Blob, signal: AbortSignal): Promise<RestoreReview>;
  /** Compare expectedRevision inside the same transaction that writes restored data. */
  applyRestore(bytes: Blob, mode: 'replace' | 'merge', expectedRevision: string,
    signal: AbortSignal): Promise<void>;
}

export type SyncTheme = 'host' | 'system' | 'light' | 'dark';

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

export function configuredPasswordRules(policy: BackupPasswordPolicy = {}): PasswordRule[] {
  const rules: PasswordRule[] = ['length'];
  if (policy.requireUppercase) rules.push('uppercase');
  if (policy.requireLowercase) rules.push('lowercase');
  if (policy.requireNumber) rules.push('number');
  if (policy.requireSpecialCharacter) rules.push('special');
  if (policy.rejectWeakPasswords ?? true) rules.push('weak');
  return rules;
}

export type BackupActivity = 'connecting' | 'checking-connection' | 'listing' | 'preparing' | 'compressing' | 'encrypting'
  | 'uploading' | 'verifying-upload' | 'downloading' | 'verifying' | 'previewing' | 'restoring' | 'password' | 'validating';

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
