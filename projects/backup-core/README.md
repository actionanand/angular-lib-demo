# @ng-ar/backup-core

[Full documentation on GitHub](https://github.com/actionanand/angular-lib-demo/blob/main/projects/backup-core/README.md) · [Live demo](https://actionanand.github.io/angular-lib-demo/backup-restore)

**22.3.6 candidate** includes the 22.3.5 Dropbox recovery and foreground progress fixes and upgrades both Android bridges to Maven Central 1.6.3 for background scheduling, network recovery and notifications.

Shared backup contracts, password policy, browser compression and encrypted backup codec for Angular 22. This is a **headless** package: it has no visual components, Dropbox OAuth, scheduler, Android plugin or file picker.

## Installation

```sh
npm install @ng-ar/backup-core@22.3.6
```

| Dependency | Version | Installation |
| --- | --- | --- |
| `@angular/core` | `^22.0.0` | Peer supplied by the Angular application |
| `tslib` | `^2.3.0` | Automatic |
| Zone.js | — | Not required |

Use Angular 22 (zoneless supported); a host may independently use Zone.js. For a ready-made backup/restore experience install `@ng-ar/backup-ui@22.3.6`; it installs all three engine dependencies automatically. Standalone `@ng-ar/manual-backup` and `@ng-ar/dropbox-sync` also install this package automatically. Do not install it separately unless using its public API directly.

## Browser codec quick start

The codec uses browser Blob, Web Crypto and compression APIs in a secure context (HTTPS or localhost). It is not a streaming native file adapter. Keep stored and decoded limits independently bounded: the recommended browser ceiling (`browserLimit`) is 64 MiB (67,108,864 bytes). Higher limits are not a supported bounded-memory browser configuration. Native Android processing is supplied by the separate published Maven 1.6.3 library.

```ts
import { browserLimit, encodeBackup, openBackup } from '@ng-ar/backup-core';

async function roundTrip(password: string, signal?: AbortSignal) {
  const original = new Blob([JSON.stringify({ version: 1, notes: ['Sample'] })],
    { type: 'application/json' });
  const stored = await encodeBackup(original, browserLimit, browserLimit, password, true, signal);
  const decoded = await openBackup(stored, browserLimit, password, true, signal, browserLimit);
  // Validate the application schema before any restore transaction.
  return JSON.parse(await decoded.text()) as unknown;
}
```

Pass a password collected from the user, never a hard-coded production secret. Without a password a new backup is not encrypted. With compression off and no password the original raw bytes are returned (reserved ARDS/ARGZ prefixes are rejected); compression alone emits ARGZ. Protected uncompressed writes use ARDS v1, protected compressed writes use ARDS v3. The decoder recognizes existing raw, ARGZ and supported ARDS v1–v3 backups. Encryption uses authenticated AES-GCM and password-derived keys; it does not validate the application's data schema.

## Public API and defaults

| API | Purpose / arguments | Defaults and supported values |
| --- | --- | --- |
| `browserLimit` | Constant in bytes | 64 MiB |
| `encodeBackup(blob, storedLimit, decodedLimit, password?, compression?, signal?)` | Encode a Blob and return `Promise<Blob>` | Both byte limits required; password omitted = no encryption; compression omitted = **false**; optional AbortSignal |
| `openBackup(blob, limit, password?, requireEncryption?, signal?, decodedLimit?)` | Decode a supported backup, return `Promise<Blob>` | Stored limit required; password omitted; requireEncryption = false; decodedLimit = limit |
| `sealBackup(blob, password, limit, signal?)` | Encrypt without compression (ARDS v1) | Password and stored byte limit required |
| `isProtectedBackup(blob)` | Check the ARDS magic bytes, return `Promise<boolean>` | Header detection only; does not authenticate or validate the file |
| `passwordFailures(password, policy?)` | Return unmet `PasswordRule[]` | Empty policy object by default; empty result means that supplied rules passed |
| `BACKUP_DATASET_GATE` | Angular DI token for cooperative dataset operation exclusion | Root-scoped gate keyed by adapter identity; not a substitute for native or database guards |
| `INITIAL_BACKUP_HOST_ACCESS` | Optional Angular DI boolean token read by backup engines | Engines default to true if omitted; set false for protected hosts before enabling |
| `SyncTheme` | Shared theme type | `host`, `system`, `light`, `dark`; this package renders no UI |

Byte limits should be positive safe integer byte counts. Stored bytes include format framing and encryption overhead; decoded limits bound the application payload. The high-level engines default compression to true; callers of this low-level codec must explicitly opt in.

Pass `true` as the fourth argument to `openBackup` for encrypted-only
browser restore. Raw and unencrypted ARGZ input then return `invalid-backup`.
The default accepts the prior formats. ARDS framing is checked before requesting
a password and supported envelopes authenticate before payload delivery.
A host can offer the original password again without replacing its saved
credential. The Angular Android engines use the matching Maven 1.6.3 policy.

## Password policy

| Property | Type | Default | Meaning |
| --- | --- | --- | --- |
| `minimumLength` | integer | 12 | Minimum Unicode code points |
| `maximumLength` | integer | 1024 | Maximum Unicode code points |
| `requireUppercase` | boolean | false | Require an uppercase letter |
| `requireLowercase` | boolean | false | Require a lowercase letter |
| `requireNumber` | boolean | false | Require a number |
| `requireSpecialCharacter` | boolean | false | Require a Unicode punctuation or symbol |
| `rejectWeakPasswords` | boolean | true | Reject common weak substrings and configured terms |
| `weakTerms` | readonly string[] | Empty | Extra case-insensitive substrings to reject |

Use sensible positive lengths with minimum no greater than maximum. The browser policy counts Unicode code points and rejects unpaired surrogates. Its default weak terms include `password`, `123456789` and `qwerty`. The native Maven policy can enforce additional requirements; validate native passwords using the native API rather than treating browser validation as authorization.

```ts
import { passwordFailures } from '@ng-ar/backup-core';

function validate(password: string) {
  return passwordFailures(password, {
    minimumLength: 8, maximumLength: 64,
    requireUppercase: true, requireLowercase: true,
    requireNumber: true, requireSpecialCharacter: true,
    rejectWeakPasswords: true,
    weakTerms: ['myapp'],
  });
}
```

Rules are `length`, `uppercase`, `lowercase`, `number`, `special` and `weak`. Do not use the helper to decide whether a native biometric or password-commit authorization is valid.

## Host adapter contracts

| Contract | Field / method | Meaning |
| --- | --- | --- |
| `SyncSnapshot` | `bytes: Blob` | Consistent application payload |
| | `revision: string` | Transaction revision, never reused after a write |
| | `fingerprint: string` | Stable logical dataset identity |
| `RestoreReview` | `summary: string` | Displayed summary of the incoming data |
| | `details?: readonly string[]` | Optional preview detail lines |
| | `canReplace?, canMerge?: boolean` | Explicit allowed restore modes; set both intentionally |
| `BackupDataAdapter` | `snapshot(signal)` | Get a consistent snapshot |
| | `preview(bytes, signal)` | Validate schema and capacity |
| | `applyRestore(bytes, mode, expectedRevision, signal)` | Guard and apply replace or merge atomically; returns Promise<void> |

### Example data adapter

This deliberately small in-memory notes example illustrates the contract; persistent apps must replace the mutation with a real transaction and perform authorization and revision checks within that transaction. Every local write must advance the revision. The fingerprint must describe the logical dataset, not the encryption output.

```ts
// notes-adapter.ts
import type { BackupDataAdapter } from '@ng-ar/backup-core';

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

## Migrate from 22.3.4 or 22.3.5

`configuredPasswordRules` reports the enabled rule labels and
`passwordFailures` remains the validation API. The optional encoding activity
callback reports compression and encryption when those steps run. Backup Core
continues to supply headless code. Use Backup UI for dialogs and the foreground
overlay.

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

The 22.3.3 release keeps the existing codec and adapter contracts. Upgrade the
engine or Backup UI package that owns this transitive dependency. Independent
apps that import this package directly can pin `@ng-ar/backup-core@22.3.3`.
Schema validation, business rules, authorization and transactional restore
belong to the consuming application's adapter.

## Migrate from 22.3.1

Keep existing imports and adapter contracts. Choose the restore requirement
explicitly when calling `openBackup` for a strict dataset and resolve Backup
Core transitively at 22.3.3 when using an engine.

## Errors, safety and further reading

The shared `DropboxSyncError` includes a typed `code` and optional `retryAfterMillis`. Handle `too-large`, `password-required`, `wrong-password`, `unsupported-encryption`, `invalid-backup`, `password-policy`, `local-changed`, `conflict`, `cancelled`, `busy`, `configuration` and `permission` explicitly where relevant. Other shared cloud codes include `disconnected`, `authorization`, `authorization-cancelled`, `network`, `rate-limited`, `provider`, `unsupported-platform` and `pending-upload`. An AbortSignal can also cause an abort exception; do not treat cancellation as success.

The codec never applies data to an application database, persists a password, authenticates a user, or decides whether a destructive restore should occur. Use the host's transaction, current authorization and explicit user consent. Do not log payloads or passwords.

- [Backup UI](https://www.npmjs.com/package/@ng-ar/backup-ui) — combined panel and themes
- [Manual Backup](https://www.npmjs.com/package/@ng-ar/manual-backup) — offline service
- [Dropbox Sync](https://www.npmjs.com/package/@ng-ar/dropbox-sync) — cloud service and panel
- [Backup Suite guide](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-SUITE.md)
- [Maven 1.6.1 integration](https://github.com/actionanand/angular-lib-demo/blob/main/documentation/BACKUP-UI-MAVEN-161-INTEGRATION.md)
- [Live demo](https://actionanand.github.io/angular-lib-demo/)
