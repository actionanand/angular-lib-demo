import type { BackupDataAdapter, BackupPasswordPolicy, SyncTheme } from '@ng-ar/backup-core';
export type { BackupDataAdapter as DropboxDataAdapter, BackupPasswordPolicy, PasswordRule,
  RestoreReview, SyncErrorCode, SyncSnapshot, SyncTheme } from '@ng-ar/backup-core';
export { DropboxSyncError, passwordFailures } from '@ng-ar/backup-core';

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
  /** Require authenticated ARDS restores, independently of the write policy. Defaults to false. */
  readonly requireEncryptedRestore?: boolean;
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
  readonly adapter: BackupDataAdapter;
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

export interface DropboxAccount { readonly id: string; readonly name: string; }

export interface BackupEntry {
  readonly id: string;
  readonly revision: string;
  readonly path: string;
  readonly size: number;
  readonly contentHash: string;
  readonly modifiedAt: string;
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
