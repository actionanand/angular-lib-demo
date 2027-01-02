# Migrate Backup UI Suite to 22.3.6

This release includes the [22.3.5 candidate changes](BACKUP-UI-SUITE-22.3.5-MIGRATION.md) and upgrades both Android bridges to [AR Dropbox Sync 1.6.3](https://github.com/actionanand/ar-dropbox-sync/releases/tag/1.6.3). The upstream release improves automatic schedule recovery, network eligibility and waiting notifications, and distinguishes finishing transfers from verified success. There are no additional Angular API or backup format changes relative to 22.3.5.

For a combined Angular 22 / Capacitor 8 app that already provides the peers:

```sh
npm install --save-exact @ng-ar/backup-ui@22.3.6
npx cap sync android
```

All three engine packages resolve transitively at exactly 22.3.6. Existing standalone users may instead upgrade their direct package to 22.3.6. Angular core and common remain `^22.0.0`; Capacitor remains `^8.0.0`; Lucide remains `^1.91.0` for Backup UI and Dropbox Sync. Minimum Android API remains 26. Both native bridges request `io.github.actionanand.ar:dropbox-sync:1.6.3` automatically via Maven Central. Align any separately declared native dependency to 1.6.3; do not mix Maven Central and JitPack variants. Keep existing host configuration, adapters, permissions, and data/credential compatibility.

Rebuild the Android binary after Capacitor sync. See [release commands](BACKUP-UI-SUITE-22.3.6-RELEASE.md).
