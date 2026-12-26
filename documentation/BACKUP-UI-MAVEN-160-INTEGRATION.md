# Backup UI suite: Maven 1.6.0 integration

The approved Backup UI suite architecture remains unchanged. The published
Maven Central artifact `io.github.actionanand.ar:dropbox-sync:1.6.0` is the
Android baseline for both Capacitor bridges. JitPack also lists 1.6.0; normal
npm consumers continue using Maven Central.

## Required release gates

- [ ] Add an opt-in bounded-memory native file-backed path to the existing
  manual bridge using Maven's actual `encodeFile` and
  `decodeFileForRestore` APIs and its closeable prepared handles. Retain
  the existing byte-array path, browser behavior and host data adapters.
  Stage ordered bounded chunks or native files, not entire Base64 strings.
- [ ] Bind every privileged operation, historical-password retry, credential
  commit and restore review to the original native host authorization and
  WebView instance. Preserve cancellation and committed-outcome semantics.
  The host must coordinate revocation at the actual native commit boundary;
  merely changing a JavaScript generation or checking a native generation
  before calling Maven is insufficient.
- [ ] Clean up encrypted and decoded staging files on cancellation, revocation,
  dismissal, route destruction and failure; keep only intentional share
  grants as documented. Validate receipt-heavy synthetic CardNest datasets
  with measured heap and temporary storage, without real user data.
- [ ] Adopt native biometric reset for both independent password scopes. Query
  the host's existing biometric preference, hide the option in browser or
  unconfigured hosts, disable it when unavailable or disabled, and use the
  foreground Android biometric prompt. Retain the existing password,
  confirmation and dynamic password-policy UI. Use a single-use native
  authorization bound to the exact review and reset; never accept a JavaScript
  authentication flag. Preserve Dropbox reset review and destructive consent.
- [ ] Execute the six deterministic native document lifecycle checks in CI
  and verify full Capacitor/WebView provider operation lifecycle, including
  cancelled and detached reads/writes.
- [ ] Verify actual Maven artifact resolution in each Android bridge and the
  independent packed consumer, not just the dependency declarations.
- [ ] Regenerate and hash the exact four npm tarballs after all integration
  work and validation. Confirm Backup UI is the only direct @ng-ar suite
  package required for a normal combined consumer.
- [ ] Complete the authorized live Dropbox and physical device validation
  gates. Do not publish or merge incomplete integration.

## Initial baseline validation

Both bridge dependency declarations now select Maven 1.6.0. The six
deterministic document checks passed locally with the checksum-pinned Kotlin
2.4.20 compiler. A new CI job invokes the same script. Complete hosted
Android resolution, provider lifecycle and integration results are still
pending.

## Baseline artifact identity

The following SHA-256 digests were calculated from the published Central
archives and matched the SHA-256 values in the published Gradle module
metadata. The packed Android fixture checks the actual resolved files rather
than trusting a dependency declaration.

| Archive | SHA-256 |
| --- | --- |
| dropbox-sync-1.6.0.aar | edb770bb83f07617e7502425f8af413305f4991a925af27ba3c1d0cebb17f2f7 |
| sync-core-1.6.0.jar | 88d2884670f718c32980ff3548ab1a590a9eeb073ab549aabbb649f93612b67d |
| sync-crypto-1.6.0.jar | 3911dc784fb2b48b9fbc58464b11777eb2cb653b1d3cb7341afc357322065860 |

A dependency bump alone does **not** deliver the file API, native credential
commit guard or biometric feature. Prior validation reports describe their
original candidate and must not be relabeled as final 1.6.0 integration tests.
