# Migrate Backup UI Suite from 22.3.2 to 22.3.3

Upgrade the suite dependency you already use. A combined application needs
only `@ng-ar/backup-ui@22.3.3` from the suite. It installs the three engines
at the same exact version. Manual-only and Dropbox-only headless hosts can
continue to use `@ng-ar/manual-backup` or `@ng-ar/dropbox-sync/headless`,
respectively. The existing standalone UI exports remain available.

```sh
npm install @ng-ar/backup-ui@22.3.3
npx cap sync android
```

Run the Capacitor command only for an Android host. The host still supplies
Angular 22, Capacitor 8 and the required Lucide peer when it uses the panels.
Keep Android API 26 or later with a supported WebView and the published
Maven Central 1.6.1 native dependency. Keep the app's existing zoneless or
Zone.js configuration.

An open settings dialog may briefly show that biometric verification is busy.
Manual Backup resamples after its native credential operation. A Dropbox
review follows the registered native engine's state and operation changes.
An unavailable authenticator or disabled preference still disables the action.

Android confirmation now clears the verified state when the native grant
expires, is revoked, is used, or is retired on activity stop. Leaving the
dialog or locking the host also clears its verification. After expiration or
preference re-enablement, verify again if permitted. Dropbox still requires
an exact current review and explicit destructive consent. If the review is
stale, request a new review. Cancel and start a new reset to select the
ordinary path explicitly.
Existing prompts, consent, native single-use proofs and expiry are unchanged.

Retain the existing adapter, authorization, namespace, scheduling and native
file configuration. Encrypted-only restore remains opt-in. A restore can
require authenticated encrypted input independently from whether new backups
are encrypted or compressed. The consumer owns database schema checks,
application rules, revision guards and transactional replacement.

See the [usage guide](BACKUP-UI-SUITE.md), [Maven 1.6.1 host setup](BACKUP-UI-MAVEN-161-INTEGRATION.md)
and [release checklist](BACKUP-UI-SUITE-22.3.3-RELEASE.md).
