import { BackupActivity } from '@ng-ar/backup-core';
import { SyncLanguage, SyncMessage, syncMessages } from './messages';

const labels: Record<BackupActivity, SyncMessage> = {
  connecting: 'connecting', 'checking-connection': 'workingConnection', listing: 'listingBackups',
  preparing: 'preparingBackup', compressing: 'compressing', encrypting: 'encrypting', uploading: 'uploading',
  'verifying-upload': 'verifyingUpload', downloading: 'downloading', verifying: 'verifying',
  previewing: 'workingPreview', restoring: 'workingRestore', password: 'updatingPassword', validating: 'validating',
};

export function backupActivityMessage(activity: BackupActivity): SyncMessage { return labels[activity]; }

export function backupActivityLabel(activity: BackupActivity, locale: SyncLanguage): string {
  return syncMessages[labels[activity]][{ en: 0, ta: 1, sa: 2 }[locale]];
}
