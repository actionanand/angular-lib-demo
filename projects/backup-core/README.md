# @ng-ar/backup-core

Shared browser backup codecs and dataset contracts for `@ng-ar/manual-backup` and
`@ng-ar/dropbox-sync`. Install `@ng-ar/backup-ui@22.3.0` for the complete Angular UI.

The package exports `BackupDataAdapter`, `BackupPasswordPolicy`, `passwordFailures`,
`encodeBackup` and `openBackup`. It reads existing raw, ARGZ and ARDS backups.
Application schema validation and transactional restore remain the host's responsibility.

Use a secure browser context and keep caller-supplied byte bounds within the
documented browser limits. The Android engines use the published AR Dropbox Sync
Maven library for native backup processing.
