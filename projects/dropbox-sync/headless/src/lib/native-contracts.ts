import { BackupEntry, RestoreReview } from './contracts';

export interface TransferProgress { readonly stage: string; readonly bytes: number; readonly total: number; }
export type NativeBiometricAvailability = 'HIDDEN' | 'DISABLED' | 'UNAVAILABLE' | 'BUSY' | 'AVAILABLE';
export interface NativeBiometricRetirement {
  namespace: string;
  sessionId: string;
  ticket: string;
  requestId: string;
  id: string;
}

export interface NativeUploadStatus {
  readonly stale: boolean;
  readonly pendingChanges: boolean;
  readonly sourceRevision: string | null;
  readonly stagedRevision: string | null;
  readonly lastUploadedRevision: string | null;
}

export interface NativePreferences {
  readonly maxBackupBytes: number | null;
  readonly retentionCount: number | null;
  readonly showSize: boolean;
  readonly showRetention: boolean;
}

export interface NativeBackupOutcome {
  readonly decision: NativeResults['check']['decision'];
  readonly uploaded: BackupEntry | null;
  readonly cleanupWarning: string | null;
}

interface Consent { readonly consent: true; }
interface Ticket { readonly ticket: string; }

export interface NativeRequests {
  check: Record<string, never>;
  keepLocal: Ticket & Consent;
  preview: { fileId: string; revision: string; contentHash?: string; password?: string; current?: boolean };
  unlockHead: { fileId: string; revision: string; contentHash: string; password: string };
  autoOffer: { fileId: string; revision: string };
  discoverOffer: Record<string, never>;
  dismissOffer: { fileId: string; revision: string; contentHash: string; kind: 'review' | 'unlock' };
  restore: Ticket & Consent & { mode: 'replace' | 'merge' };
  dismiss: Ticket;
  reviewReset: Record<string, never>;
  biometricResetAvailability: Ticket & { observationId?: string };
  stopBiometricResetAvailability: Ticket & { observationId: string };
  authenticateReset: Ticket & { requestId: string; title: string; cancel: string };
  releaseResetBiometric: { requestId: string };
  confirmReset: Ticket & Consent & { password?: string; confirmation?: string; biometricProof?: string };
  resumeReset: Consent;
  validatePassword: { password: string };
  abandonUpload: Consent;
  preferences: Record<string, never>;
  retention: Consent & { count: number | null };
  sizeLimit: { bytes: number | null };
}

export interface NativeResults {
  check: { decision: 'CURRENT' | 'UPLOAD' | 'RESTORE_AVAILABLE' | 'CONFLICT'; remote: BackupEntry | null;
    ticket: string | null; details?: RestoreReview | null };
  keepLocal: { uploaded: BackupEntry | null; cleanupWarning: string | null };
  preview: RestoreReview & Ticket & { details: readonly string[]; canReplace: boolean; file?: BackupEntry };
  unlockHead: void;
  autoOffer: { offered: boolean };
  discoverOffer: { file: BackupEntry; kind: 'review' | 'unlock' } | null;
  dismissOffer: void;
  restore: { changed: boolean; summary: string; localChangesPending: boolean; syncBaselineRecorded?: boolean | null };
  dismiss: void;
  reviewReset: Ticket & { accountName: string; files: readonly BackupEntry[]; willBackUpLocalData: boolean; pending: boolean;
    biometric?: NativeBiometricAvailability };
  biometricResetAvailability: { status: NativeBiometricAvailability };
  stopBiometricResetAvailability: void;
  authenticateReset: { id: string };
  releaseResetBiometric: void;
  confirmReset: { recovery: BackupEntry | null };
  resumeReset: { recovery: BackupEntry | null };
  validatePassword: { characterCount: number; failures: readonly string[]; rules?: readonly string[];
    minimumLength?: number | null; maximumLength?: number | null };
  abandonUpload: void;
  preferences: NativePreferences;
  retention: NativePreferences;
  sizeLimit: NativePreferences;
}
