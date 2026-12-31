# Migrate Backup UI Suite from 22.3.4 to 22.3.5

Combined consumers need only `@ng-ar/backup-ui@22.3.5` from the suite. It pulls
the three engines at the same version. Manual-only and Dropbox-only apps can
keep their standalone components or their headless APIs. Backup Core provides
shared headless contracts. Manual Backup and `@ng-ar/dropbox-sync/headless`
provide engine APIs. Backup UI and the Dropbox root entry point expose panels.

After release, run the following for a combined Capacitor application.

```sh
npm install --save-exact @ng-ar/backup-ui@22.3.5
npx cap sync android
```

Existing Android hosts stay on Maven Central 1.6.2 and minimum API 26. Keep
the host adapter, native authorization and restore policy. Browser hosts
can use zoneless Angular or their existing Zone.js configuration.

Password creation, change and reset use the configured policy. TypeScript
defaults remain a 12–1024 Unicode code point length range and weak-password
screening. Uppercase, lowercase, number and special-character requirements
default to off. The options are `minimumLength`, `maximumLength`,
`requireUppercase`, `requireLowercase`, `requireNumber`,
`requireSpecialCharacter`, `rejectWeakPasswords` and `weakTerms`. Configure
the matching policy on the Android Dropbox host as well. The panel waits for
native Dropbox validation and combines that result with explicitly configured
Angular rules. Manual Backup validates the same configuration at submission
and in its Android bridge. Existing encrypted backup passwords still follow
the unlock and restore paths and can predate the creation policy.

If Dropbox history changes during setup, the panel opens the appropriate
review or unlock flow. If a complete listing shows previously verified
backups are gone, review and confirm a fresh backup. An ambiguous upload
can be verified after another device adds or prunes a file. Verification
settles only that receipt. Review the latest history before another write.
The panel offers abandonment only for an absent upload file and unchanged
history, and checks both again at confirmation. Unreadable or conflicting
evidence stays in place. Users can refresh, review available Dropbox backups or
use Manual Backup independently. Keep-local writes create a separate file.
Web preserves the history. Android retention remains under Maven's native
policy and runs after verification. [Browser and Android usage](BACKUP-UI-SUITE.md)

The shared modal blocks foreground input and exposes cancellation when the
operation permits it. The essential spinner continues rotating under reduced
motion. Progress labels follow the active work. Android background tasks
retain their own progress and minimize controls. [WSL2 and release commands](BACKUP-UI-SUITE-22.3.5-RELEASE.md)
