# Migrate Backup UI Suite to 22.3.4

Upgrade the direct suite package you use. Combined applications declare only
`@ng-ar/backup-ui`. Its three engine dependencies resolve at exactly 22.3.4.
Manual-only and Dropbox-only applications can keep their existing standalone
components or headless entry points. Browser hosts can keep their Angular
zoneless or Zone.js setup and omit the Capacitor sync step.

```sh
npm install --save-exact @ng-ar/backup-ui@22.3.4
npx cap sync android
npm ls @ng-ar/backup-ui @ng-ar/manual-backup @ng-ar/dropbox-sync @ng-ar/backup-core
```

Run these installation commands once 22.3.4 is published. For a review build,
install the four local archives as shown in the release guide. Both Android
bridges resolve `io.github.actionanand.ar:dropbox-sync:1.6.2` from Maven Central.
If your application also declares the native dependency directly, align it
to 1.6.2 and rebuild the app. The minimum remains API 26. CardNest's reviewed
feature-branch manifest already declares Backup UI as its sole direct suite
dependency. Its Angular package change is the same version update above.
CardNest's separate `scripts/verify-backup-maven.gradle` still asserts the
1.6.1 coordinates and AAR digest. Its Android verification will also need the
1.6.2 coordinates and digest when CardNest migrates.

Maven 1.6.2 restarts waiting-notification observation after transient
WorkManager and storage errors, with backoff from one to 60 seconds within
the original schedule window. Dismissing a recovered notice stops
observation. WorkManager owns the queued work and retries. The Capacitor
bridge continues to expose operation state and the optional Android
notification permission. Keep existing adapter contracts, authorization,
biometric reset, compression, restore policy and notification settings.

[Maven 1.6.2 release notes](https://github.com/actionanand/ar-dropbox-sync/releases/tag/1.6.2) · [Suite usage](BACKUP-UI-SUITE.md) · [Host integration from 22.3.3](BACKUP-UI-MAVEN-161-INTEGRATION.md) · [Release commands](BACKUP-UI-SUITE-22.3.4-RELEASE.md)
