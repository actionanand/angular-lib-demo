# @ng-ar/backup-ui

[Full documentation on GitHub](https://github.com/actionanand/angular-lib-demo/blob/main/projects/backup-ui/README.md) · [Live demo](https://actionanand.github.io/angular-lib-demo/backup-restore)

**22.3.6 candidate** includes the 22.3.5 Dropbox recovery and foreground progress fixes and upgrades both Android bridges to Maven Central 1.6.3 for background scheduling, network recovery and notifications.

Standalone Backup & Restore panels for Angular 22 and Capacitor Android. The
suite combines offline file backup with the existing Dropbox panel. Each part
can also be used independently.

## Installation

```sh
npm install @ng-ar/backup-ui@22.3.6 @capacitor/core@^8 @lucide/angular@^1.91.0
```

Angular core and common `^22.0.0` are peers. The Manual Backup, Dropbox Sync and
Backup Core 22.3.6 packages install transitively. Use the Angular app's normal zoneless or
Zone.js configuration. Zone.js is not a package dependency and the production demo is zoneless.

| Dependency | Supported version | How installed |
| --- | --- | --- |
| `@angular/core`, `@angular/common` | `^22.0.0` | Peer dependencies supplied by the Angular app |
| `@capacitor/core` | `^8.0.0` | Required peer, including browser builds |
| `@capacitor/android`, `@capacitor/cli` | Matching Capacitor 8.x | Install for native Android only |
| `tslib` | `^2.3.0` | Automatic dependency |
| `@lucide/angular` | `^1.91.0` | Required peer for icons |
| `@ng-ar/backup-core`, `@ng-ar/dropbox-sync`, `@ng-ar/manual-backup` | `22.3.6` | Automatically installed, exact matching versions |
| AR Dropbox Sync Maven | `1.6.3` | Automatically resolved by both Android plugins from Maven Central |

If the Angular app already provides its peers, `npm install @ng-ar/backup-ui@22.3.6` is enough. For normal combined use, do not declare the three engine packages separately. Add a direct engine dependency only when your app directly uses its standalone APIs.

## Quick start

```ts
import { BackupRestorePanel, provideBackup } from '@ng-ar/backup-ui';
import { notesAdapter } from './notes-adapter';

export const providers = provideBackup({
  appName: 'Notes', namespace: 'notes', prefix: 'Notes', extension: 'bknotes', adapter: notesAdapter,
  manual: { nativeFiles: {} },
  dropbox: {
    directory: '/notes-backups',
    appKey: '<public-app-key>', redirectUri: 'https://example.org/settings',
  },
});
```

Add the providers to app or route configuration. Import `BackupRestorePanel`
in a standalone component and render `<ng-ar-backup-restore />`.

Inject `BackupSuiteAccess` in the same provider scope and call
`setHostAccess(false)` when locking, changing the PIN, deleting all data or
replacing the dataset. Call `setHostAccess(true)` after the host approves the
current dataset access. Use a unique stable namespace for each dataset that
needs its own credentials. The host controls the corresponding native generation.
Set `initialHostAccess: false` to start a protected suite with both engines closed.

For manual-only use, omit `dropbox`. For Dropbox-only use, set `manual: false`
and provide `dropbox`. Standalone components are `ManualBackupPanel`
(`<ng-ar-manual-backup />`) and the existing `DropboxSyncPanel`
(`<ng-ar-dropbox-sync />`). Use the corresponding engine provider if you
mount one panel by itself.

## Host data adapter

The common adapter takes consistent snapshots and reports a stable fingerprint.
In `preview`, validate the decoded bytes and return a meaningful summary and
allowed restore modes. In `applyRestore`, compare the expected revision and
check current host authorization in the same transaction as the data write.


### Example data adapter

This deliberately small in-memory notes example illustrates the contract; persistent apps must replace the mutation with a real transaction and perform authorization and revision checks within that transaction. Every local write must advance the revision. The fingerprint must describe the logical dataset, not the encryption output.

```ts
// notes-adapter.ts
import type { BackupDataAdapter } from '@ng-ar/backup-ui';

let notes = ['Sample note'];
let revision = 0;
let authorized = true; // Replace with your application's independent access decision.

async function decode(bytes: Blob): Promise<string[]> {
  const data: unknown = JSON.parse(await bytes.text());
  if (!Array.isArray(data) || !data.every(note => typeof note === 'string')) {
    throw new Error('Invalid notes snapshot');
  }
  return data;
}

export const notesAdapter: BackupDataAdapter = {
  async snapshot(signal) {
    signal.throwIfAborted();
    if (!authorized) throw new Error('Host access denied');
    const content = JSON.stringify(notes);
    return { bytes: new Blob([content]), revision: String(revision), fingerprint: content };
  },
  async preview(bytes, signal) {
    const incoming = await decode(bytes);
    signal.throwIfAborted();
    if (!authorized) throw new Error('Host access denied');
    return { summary: `${incoming.length} notes`, canReplace: true, canMerge: false };
  },
  async applyRestore(bytes, mode, expectedRevision, signal) {
    const incoming = await decode(bytes);
    signal.throwIfAborted();
    if (!authorized || mode !== 'replace' || expectedRevision !== String(revision)) {
      throw new Error('Restore guard no longer holds');
    }
    // In a persistent host, compare and replace atomically inside the database transaction.
    notes = incoming;
    revision++;
  },
};
```

For a combined consumer, import `BackupDataAdapter` from `@ng-ar/backup-ui` instead, so the app needs only that direct suite dependency. Standalone manual consumers can import the type from `@ng-ar/manual-backup`; Dropbox consumers can use its `DropboxDataAdapter` alias. Do not expose merge unless your schema defines deterministic merge semantics.

## Combined configuration and panel inputs

| Property | Type | Required | Default | Supported values | Purpose |
| --- | --- | --- | --- | --- | --- |
| `appName` | string | Yes | — | Display name | Name the application |
| `adapter` | `BackupDataAdapter` | Yes | — | Host adapter | Share one dataset between engines |
| `namespace`, `prefix`, `extension` | string | No | `backup`, `Backup`, `ards` | Safe namespace and filename parts | Inherit from top-level config or Dropbox values when supplied; per-engine overrides win |
| `manual` | options or `false` | No | Enabled | [Manual configuration](https://github.com/actionanand/angular-lib-demo/tree/main/projects/manual-backup#ng-armanual-backup) | Configure or hide manual backup |
| `dropbox` | options | No | Omitted | [Dropbox configuration](https://github.com/actionanand/angular-lib-demo/tree/main/projects/dropbox-sync#configuration) | Configure and show Dropbox |
| `theme` | string | No | `host` | `host`, `system`, `light`, `dark` | Set the default theme |
| `initialHostAccess` | boolean | No | `true` | `true`, `false` | Set access before either engine starts |
| `language`, `fallbackLanguage` | panel inputs | No | `en` | `en`, `ta`, `sa` | Choose a supported language |
| `themeMode` | panel input | No | Inherit | Same as `theme` | Override the panel theme |
| `manualTranslations`, `dropboxTranslations` | partial dictionaries | No | Empty | Localized strings | Override individual labels |

### Inherited engine settings

| Setting | Manual default | Dropbox default | Supported values |
| --- | --- | --- | --- |
| `passwordProtection` | true | false | true / false |
| `compressionEnabled` | true | true | true / false |
| `passwordPolicy` | Shared default | Shared browser default; Android host policy | min 12, max 1024 Unicode code points by default, optional uppercase/lowercase/number/special requirements all false, weak-password checking true, extra weak terms empty |
| `maximumBytes` | 64 MiB | Browser 64 MiB; native host cap | Browser/legacy 1–67,108,864 bytes; native Dropbox host limits |
| `maxDecodedBackupBytes` | 64 MiB | Browser 64 MiB; native adapter/format limit | Independent decoded cap; browser/legacy 1–67,108,864 bytes |
| `nativeFiles` | Omitted (legacy byte path) | N/A; independently use native Dropbox file adapter | Manual opt-in object with stored/decoded defaults of 256 MiB each, 1 byte–1 GiB each |
| `saveEnabled`, `shareEnabled` | true, true | N/A | true / false |
| `filename` | Timestamped prefix + extension | N/A | Manual filename callback with safe filename |
| `legacyExtensions`, `legacyDecode` | Omitted | N/A | Manual host extension list and async decoder |
| `datasetBusy` | Omitted (suite also checks cloud work) | N/A | Host boolean callback |
| `enabled` | N/A | true | true / false |
| `directory`, `appKey`, `redirectUri` | N/A | Directory required; app key for live account; redirect for browser OAuth | Registered Dropbox app, slash-prefixed remote directory and exact HTTPS callback |
| `retentionCount` | N/A | Omitted (unlimited) | Positive integer, Android only when host policy permits |
| `retentionScope` | N/A | owned-only | owned-only, managed-directory (Android) |
| `showAndroidSizeSettings`, `showAndroidRetentionSettings` | N/A | false, false | true / false when host policy permits |
| `initialSchedule` | N/A | Browser manual, 03:00, Sunday (7), connected | off/manual/daily/weekly; local HH:mm; ISO weekday 1–7; browser connected, Android connected/metered/unmetered/wifi; Android reads host schedule |
| `hostTheme` | N/A | System | Dropbox host resolver returns system/light/dark |

See the linked engine README tables for complete type signatures, restrictions, native background options and detailed password-policy definitions. Setting a nested engine's theme is optional. Use `manual: false` or omit `dropbox` to remove that engine, rather than registering a duplicate provider.

Both engines compress by default. Manual backup password protection defaults
to `true` and Dropbox protection defaults to `false`. Each engine stores its
own credentials. Browser passwords are session-only. Android uses its
Keystore-backed vaults. Save confirms a completed write
where the API reports one. Browser download and share handoff have their own
statuses. Browser background work depends on the browser keeping its tab alive.

On Android, use API 26 or later with an Angular-supported WebView and Capacitor
8. Register both native authorization boundaries where applicable. Add
`@ng-ar/manual-backup` and `@ng-ar/dropbox-sync` to the Capacitor
`includePlugins` allowlist alongside your other plugins if the packages only
appear transitively. Keep `loggingBehavior: 'none'` and run `npx cap sync android`.
Dropbox requires its native dataset adapter for operations that run without a
WebView. The native engines use Maven 1.6.3. Native iOS is unsupported.
[Capacitor configuration](https://capacitorjs.com/docs/v8/config)

Browser and legacy manual transport cap stored and decoded bytes at 64 MiB.
`manual.nativeFiles` opts into separate Android file limits with bounded bridge
chunks. Native Dropbox file-backed transfers have independent settings and can
run outside the WebView. The native host can opt into biometric recovery using
its existing security preference. See the engine references for registration.

Existing imports of `DropboxSyncPanel` from `@ng-ar/dropbox-sync` continue to
work. For headless cloud use, import `DropboxSyncService` and its providers
from `@ng-ar/dropbox-sync/headless`. See the
[backup suite guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md).

## Encrypted-only restore

Set `manual.requireEncryptedRestore` and `dropbox.requireEncryptedRestore`
separately. Each defaults to `false` and is forwarded to its engine. Write
protection and compression still control new backups independently.
`manual.restoreExtensions` optionally filters filenames before decoding and
applies to generated and selected save filenames. When no explicit extension
is configured, the default filename uses `ards` if it is allowed or the
first allowed extension otherwise. Supply a matching name when overriding it.
On Android, match the Angular Dropbox option in the registered Maven host.

## Common consumption patterns

Choose one provider for the dataset; do not instantiate a second engine for the same panel or independently register it alongside the combined provider.

```ts
import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { BackupRestorePanel, provideBackup } from '@ng-ar/backup-ui';
import { notesAdapter } from './notes-adapter';

@Component({
  selector: 'app-root',
  imports: [BackupRestorePanel],
  template: '<ng-ar-backup-restore language="en" themeMode="system" />',
})
class App {}

bootstrapApplication(App, {
  providers: provideBackup({
    appName: 'Notes', namespace: 'notes', adapter: notesAdapter,
    manual: {
      passwordProtection: true, compressionEnabled: true, requireEncryptedRestore: true,
      nativeFiles: { maximumBytes: 256 * 1024 ** 2, maxDecodedBackupBytes: 256 * 1024 ** 2 },
      passwordPolicy: { minimumLength: 12, maximumLength: 64, requireNumber: true },
    },
    dropbox: {
      appKey: 'YOUR_PUBLIC_APP_KEY', directory: '/notes-backups',
      redirectUri: 'https://example.org/settings',
      passwordProtection: true, compressionEnabled: true, requireEncryptedRestore: true,
      initialSchedule: { frequency: 'manual', time: '03:00', weekday: 7, network: 'connected' },
    },
  }),
});
```

The example assumes the dataset is already authorized. Protected apps must set `initialHostAccess: false` and open access only after their independent host authorization succeeds. Register the real HTTPS callback URL and Dropbox App Folder scopes for the cloud engine. For the cloud-only and manual-only examples below provide the matching native host when using Android.

```ts
// Manual only — no Dropbox credentials, scheduler or account:
provideBackup({ appName: 'Notes', namespace: 'notes', adapter: notesAdapter,
  manual: { nativeFiles: {} } });

// Dropbox only — hide the manual panel:
provideBackup({ appName: 'Notes', namespace: 'notes', adapter: notesAdapter,
  manual: false,
  dropbox: { appKey: 'YOUR_PUBLIC_APP_KEY', directory: '/notes-backups',
    redirectUri: 'https://example.org/settings' },
});
```

To mount individual panels using the combined provider, import `ManualBackupPanel` or `DropboxSyncPanel` from Backup UI and render the corresponding selector. The provider must enable that engine. If using standalone engine providers or headless APIs, import them from their owning package; the engine READMEs list the full configuration and service APIs.

### Localization and live theme preferences

```html
<ng-ar-backup-restore
  [language]="language()"
  fallbackLanguage="en"
  [themeMode]="darkMode() ? 'dark' : 'light'" />
```

`language` accepts language strings, including tags such as `ta-IN`; the language prefix selects en/ta/sa and other values use the fallback. `manualTranslations` and `dropboxTranslations` are partial message dictionaries; individual standalone panels call the input `translations`. Use the exported `ManualBackupMessage` (Backup UI) and `SyncMessage` (Dropbox Sync) keys; leave unspecified strings to the library translations. Manual theme is configured by `manual.theme`, Dropbox theme by `dropbox.theme`, otherwise inherited from `theme`. An explicit panel `themeMode` takes priority.

## Theme customization

### Custom colors, spacing and typography

Use the host's global stylesheet (or a scoped wrapper class) to set the inherited CSS custom properties. This works with Angular's default component style encapsulation; there is no need for `::ng-deep` or to edit the library's styles. Pass `[themeMode]="'light'"` or `[themeMode]="'dark'"` to choose the built-in fallback palette, then override tokens. With `system` the palette follows `prefers-color-scheme`. On the Dropbox panel, `host` uses `hostTheme()` if supplied, otherwise system mode; the manual panel's `host` mode follows the system fallback and inherited custom properties. A combined panel allows one explicit `themeMode` to override both.

```html
<div class="my-backup-theme" [class.dark]="darkMode()">
  <ng-ar-backup-restore [themeMode]="darkMode() ? 'dark' : 'light'" />
</div>
```

```css
/* styles.scss: example brand palette shared by both panels */
.my-backup-theme {
  --ng-ar-ds-primary: #2458a6;
  --ng-ar-ds-primary-hover: #19417c;
  --ng-ar-ds-primary-contrast: #fff;
  --ng-ar-ds-surface: #fff;
  --ng-ar-ds-text: #172033;
  --ng-ar-ds-muted: #4b586c;
  --ng-ar-ds-border: #d7deea;
  --ng-ar-ds-danger: #a32f38;
  --ng-ar-ds-background: #f1f5fb;
  --ng-ar-ds-secondary-surface: #e4edf9;
  --ng-ar-ds-primary-soft: #d9e7fa;
  --ng-ar-ds-radius: .9rem;
  --ng-ar-ds-control-radius: .55rem;
  --ng-ar-ds-space: 1rem;
  --ng-ar-ds-shadow: 0 8px 24px #15274518;
  --ng-ar-ds-font: system-ui, sans-serif;
  --ng-ar-ds-dialog-width: 36rem;
}
.my-backup-theme.dark {
  --ng-ar-ds-primary: #8bb9ff;
  --ng-ar-ds-primary-hover: #b4d2ff;
  --ng-ar-ds-primary-contrast: #101a2d;
  --ng-ar-ds-surface: #182233;
  --ng-ar-ds-text: #eef3ff;
  --ng-ar-ds-muted: #b4c0d5;
  --ng-ar-ds-border: #40516e;
  --ng-ar-ds-danger: #ffb4b4;
  --ng-ar-ds-background: #101928;
  --ng-ar-ds-secondary-surface: #253349;
  --ng-ar-ds-primary-soft: #314c74;
  --ng-ar-ds-shadow: 0 8px 24px #0005;
}
```

Toggle the wrapper's `dark` class together with the panel's dark mode (for example `[class.dark]="darkMode()"`). Here `darkMode` is the host's own boolean signal. For standalone Dropbox or Manual Backup panels substitute their selector. Use accessible foreground/background contrast and test light and dark modes.

| Custom property (prefix `--ng-ar-ds-`) | Used by | Default/fallback |
| --- | --- | --- |
| `primary` | Both | Light #28684e; dark manual #79cba3, Dropbox #65b890 |
| `primary-hover` | Both | Light #17523b; dark manual #a1ddb8, Dropbox #8fd0ae |
| `primary-contrast` | Both | Light #fff; dark manual #15231b, Dropbox #10291e |
| `surface` | Both | Light #fff; dark #17211c |
| `text` | Both | Light #17251e; dark #edf4ef |
| `muted` | Both | Light manual #56645d, Dropbox #5f6c65; dark manual #aebcb3, Dropbox #a3b1a9 |
| `border` | Both | Light manual #dce4dc, Dropbox #dde3dd; dark manual #39483f, Dropbox #2e3d35 |
| `danger` | Both | Light manual #9e3434, Dropbox #a94440; dark manual #ffa8a3, Dropbox #efaaa5 |
| `radius` | Both | 1rem |
| `control-radius` | Both | Manual .65rem; Dropbox .6rem (some surfaces .75rem) |
| `space` | Both | Responsive .75–1.25rem |
| `shadow` | Both | Theme-dependent built-in elevation |
| `font` | Both | inherit |
| `dialog-width` | Both | 33rem, bounded by viewport |
| `background` | Dropbox | Light #f5f6f1; dark #101713 |
| `secondary-surface` | Dropbox | Light #eef1eb; dark #1f2c25 |
| `primary-soft` | Dropbox | Light #e2efe8; dark #203b2f |
| `focus` | Dropbox | Primary color |
| `control-border` | Dropbox | Muted color |
| `control-height` | Dropbox | 2.75rem, minimum 44px |
| `icon-size` | Dropbox | 1.125rem, maximum 24px |

The manual panel also accepts `--ng-ar-ds-hover` and `--ng-ar-ds-contrast` as fallback aliases; prefer the shared primary tokens above. Native Android system dialogs and biometric prompts are controlled by Android, not these CSS values.

## Android configuration and security

Capacitor 8 with min SDK 26 and a supported WebView is required. Add the active engine plugins to an existing allowlist; preserve other plugins:

```ts
// capacitor.config.ts (fragment)
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.example.notes',
  appName: 'Notes',
  webDir: 'dist/notes/browser',
  loggingBehavior: 'none',
  includePlugins: ['@ng-ar/manual-backup', '@ng-ar/dropbox-sync'],
};
export default config;
```

Adjust application id, webDir and existing plugin entries for the host. For manual-only omit the Dropbox entry. Run `npx cap sync android`. Both bridges use Maven Central 1.6.3; do not add conflicting Maven/JitPack variants. See the native host registration examples in the engine READMEs and the integration guide. Cloud-only apps that need a native adapter without an Angular snapshot can use the separate `provideNativeDropboxSync` provider.

Use the application's existing native authorization coordinator and biometric preference. Manual and cloud credentials are separate. Biometric reset is hidden on web and unconfigured hosts; unavailable or disabled states disable the action. Only the real Android prompt can issue a native grant; it is expiring, single use, and tied to the correct scope. An authenticated Dropbox reset still needs a review and explicit destructive confirmation; it does not need the forgotten password. Native host revocation must happen before Angular access is retired. Avoid a JS-provided authentication flag.

For the shared dataset transaction, the application owns consistent snapshots, schema and capacity checks, revision checks, receipt integrity and authorized atomic replacement/merge. Native workers can operate without a WebView, so protect the same backing store. Browser/legacy byte transport is limited to 64 MiB each; opt-in native files default to 256 MiB each and permit configuration up to 1 GiB. Adapters that materialize a Blob need their own memory budget.

## Migrate from 22.3.4 or 22.3.5

Both panels have a shared blocking loader above the active popup. It uses
the current theme and keeps the essential spinner running under reduced motion.
Dropbox now leaves password setup when Dropbox history changes and prompts
for review, unlock or a deliberate fresh backup. Refresh can verify an
interrupted upload independently of any later history changes. Those changes
still require review before another Dropbox write. While an upload remains
unresolved, the panel offers only applicable recovery actions and Manual
Backup stays available independently. Existing credentials and restore policy
remain in effect.

Upgrade your existing suite dependency to 22.3.6. In a combined app,
`@ng-ar/backup-ui@22.3.6` resolves the other three packages automatically.
On Capacitor Android, run `npx cap sync android` and rebuild. Both plugins resolve Maven
Central 1.6.3 automatically. If your host pins the native dependency, align
it to 1.6.3. Keep the host authorization and existing data adapter.
Current password-policy options and encrypted backup compatibility carry
forward. [Migration guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.6-MIGRATION.md)

## Migrate from 22.3.3

Upgrade your existing direct Backup Suite dependency to 22.3.4. A combined app
needs only `@ng-ar/backup-ui@22.3.4` from the suite. It resolves the three
engine packages transitively. On Android, run `npx cap sync android` and
rebuild against Maven Central. If your host pins the native library directly,
align it to 1.6.2. Keep your adapter, settings and notification permissions.
[Migration guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.4-MIGRATION.md)

## Migrate from 22.3.2

Upgrade the direct suite dependency to `@ng-ar/backup-ui@22.3.3` and run
`npx cap sync android` if applicable. Keep the registered host, data adapter
and matching Maven 1.6.1 configuration. Manual Backup and Dropbox describe a
busy biometric check as temporary and update only the current dialog or
review. Disabled and unavailable controls stay disabled. Encrypted-only
restore remains opt-in and independent of compression and password protection.

The biometric reset dialogs clear verification when the native grant expires,
the host disables biometrics, or Android stops the activity. When the action
becomes available, verify again to continue the selected biometric reset.
Closing the dialog and starting a new reset is a separate decision. For
Dropbox, review the current account and files again whenever the previous
review is invalid. A successful prompt does not grant deletion consent.

## Migrate from 22.3.1

Use 22.3.3 as the single direct Backup Suite dependency and keep existing
host adapters. Synchronize Capacitor after rebuilding the Android host with
the matching restore policy. [Suite migration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE-22.3.3-MIGRATION.md)

## Migration and troubleshooting

- Existing Dropbox-only applications may keep their current engine, provider, namespace and backup naming, or migrate to the combined provider without duplicating the service.
- Install all exact 22.3.3 suite dependencies through Backup UI. Run `npm ls @ng-ar/backup-core @ng-ar/backup-ui @ng-ar/manual-backup @ng-ar/dropbox-sync` to check one matching version of each.
- Keep the prior manual legacy decoder if your host format differs from raw/ARGZ/ARDS. Verify a real old backup before removing the old import path.
- If a panel is absent, verify the engine was enabled in `provideBackup`. If it is locked, verify the native authorization boundary and `initialHostAccess`.
- If native operations fail, check plugin sync, supported WebView, host registration and the Maven/Kotlin toolchain. Android-only capabilities are unavailable on web/native iOS. Browser background tasks require a live page.
- See [Manual Backup](https://www.npmjs.com/package/@ng-ar/manual-backup), [Dropbox Sync](https://www.npmjs.com/package/@ng-ar/dropbox-sync) and [Backup Core](https://www.npmjs.com/package/@ng-ar/backup-core) for every engine-specific setting, defaults and supported values.

## Further reading

- [Backup Suite guide and adapter example](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md)
- [Maven 1.6.1 host integration, biometric policy and CardNest migration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-MAVEN-161-INTEGRATION.md)
- [Native library](https://github.com/actionanand/ar-dropbox-sync/tree/1.6.1)
- [Live Angular demo](https://actionanand.github.io/angular-lib-demo/)
