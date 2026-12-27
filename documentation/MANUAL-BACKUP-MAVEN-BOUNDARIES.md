# Manual backup boundaries in Maven 1.5.0

> Historical design proposal. Maven 1.6.0 now provides guarded credential
> commits, native file APIs and optional biometric reset. See the
> [1.6.0 integration guide](BACKUP-UI-MAVEN-160-INTEGRATION.md) for the
> coordinated host contract and release validation.

## Credential commit

The published `1.5.0` tag contains the byte-array manual manager used by the
Angular library. `ManualBackupPasswordManager.setPassword`, `changePassword`
and `resetPassword` enter a manager mutex and `DeviceStore.withManualLock`.
The store stages and syncs a new record, then replaces `manual-password` with
`Os.rename`. A reset uses the inactive key slot before replacing the record.
The previous record remains authoritative until that rename succeeds.

The bridge validates an opaque authorization handle against its namespace,
WebView plugin instance and current native host generation. It rechecks the
handle after waiting for the bridge mutex. Maven 1.5.0 accepts neither the
handle nor a host commit coordinator, so the bridge cannot interrupt a request
waiting on Maven's internal mutex by revoking only the host generation. A
coroutine check before `saveManualPassword`, or a callback immediately before
rename, would still leave a race between the check and the rename. An
authorization change after a successful rename cannot undo the mutation.

## Proposed compatible upstream API

Retain all existing JVM signatures and delegate them through the current
unrestricted path. Add explicit overloads for creation, change and reset that
accept an optional host-supplied commit coordinator plus a captured immutable
dataset authorization identity. The guarded overload should have these steps:

1. Capture the authorization identity before waiting for the credential mutex.
   Check cancellation while waiting and check the same identity after obtaining
   the manager mutex and store lock. Never substitute the new generation for
   a retired identity.
2. Prepare the encrypted record and sync its staging file with normal
   cancellation. Only stages that leave the currently pointed-to credential
   intact may occur before the commit guard.
3. Under the credential lock, ask the coordinator to execute a short,
   synchronous rename closure. Host revocation and this closure must acquire
   the same host lock or an equivalent linearizable coordinator. Check the
   original authorization again inside that coordination boundary. Document
   the lock order and prohibit callbacks that acquire the credential mutex
   while holding the host lock. Do not run unrelated storage work under the
   host lock.
4. If revocation wins, discard the staged record and report a typed
   authorization denial. If rename wins, retain a committed success even when
   cancellation or revocation arrives before delivery to the caller. Separate
   successful commit from delivery to a destroyed waiter. A later authorized
   caller can read the actual credential state. A rename failure reports an
   uncommitted storage failure.

Deterministic tests should use barriers on entry to the internal mutex, after
record staging, immediately inside the commit coordinator and after rename.
Exercise revoke-before-commit, commit-before-revoke, cancellation while waiting,
late cancellation, failed rename and reset from an unreadable record. Assert
both the typed outcome and the credential on disk. Keep the existing overloads
and their tests for binary compatibility.

Strict revocation at commit remains a release boundary for hosts that require
it. This proposal requires separate Maven review and implementation approval.

## File-oriented manual backup

The published manual credential manager exposes `encode(ByteArray)` and
`decode(ByteArray)` / `decodeForRestore(ByteArray)`. The existing file-oriented
Dropbox and codec APIs do not expose a file-oriented operation using the
manager's scoped manual credential and its restore classifications. The manual
WebView boundary therefore keeps the 64 MiB staging ceiling.

A separate upstream proposal could add file or caller-owned stream overloads
to that manager. Preserve the same vault scope, compatibility, limits, restore
classification and cancellation outcomes. Use the existing file codec and
verified temporary output. Define ownership and cleanup for staged input and
output, and return an output handle without Base64 transport. Keep the Dropbox
streaming pipeline and the current byte-array overloads unchanged.
