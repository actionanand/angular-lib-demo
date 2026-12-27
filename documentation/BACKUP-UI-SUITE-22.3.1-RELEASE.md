# Backup UI Suite 22.3.1 — documentation publication patch

All four packages are aligned at 22.3.1. This is a maintenance release for
npm documentation and publishing metadata: Angular APIs, native code, Maven
Central 1.6.0, the backup wire format, peer dependencies and host authorization
behavior are unchanged from 22.3.0. Historical 22.3.0 archive checksums and
validation results remain in [the previous validation report](BACKUP-UI-SUITE-VALIDATION.md)
and [its manifest](BACKUP-UI-SUITE-SHA256SUMS). Physical-device and live-service
validation are still separate gates for consumer production deployment.

Each package includes its entire detailed root-level README covering
installation, dependencies, usage and API/defaults (plus localization and
theming for the UI packages). Each package's npm homepage now links directly
to its own README in GitHub. Its README also links to the live demo.

The 22.3.0 files were correctly included in the published tarballs, but the
npm package pages did not render them; Backup Core, Manual Backup and Backup
UI had nonempty top-level registry README metadata while Dropbox Sync did not.
The staged-publish placeholder `0.0.0-stage` was present for all four. See
[npm/cli#9405](https://github.com/npm/cli/issues/9405) for the related registry
issue. Do not unpublish or overwrite a published release.

## Build and verify exact archives

Use the repository's supported Linux/WSL Node.js and npm environment, with
the current lockfile and Playwright browser installed. Run from the repository root.

```bash
npm ci
npm run validate
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
npm run test:backup-packed -- dist

release_dir=dist/backup-suite-release-22.3.1
mkdir -p "$release_dir"
for pkg in backup-core backup-ui dropbox-sync manual-backup; do
  cp "dist/ng-ar-$pkg-22.3.1.tgz" "$release_dir/"
done
node scripts/verify-backup-readmes.mjs "$release_dir" > "$release_dir/SHA256SUMS"
(cd "$release_dir" && sha256sum -c SHA256SUMS)
```

The [22.3.1 SHA-256 manifest](BACKUP-UI-SUITE-22.3.1-SHA256SUMS) records
the isolated Linux minimum-version build. Its four archives passed the exact
README and manifest checks. Against the downloaded, checksum-verified
published 22.3.0 archives, only `package/README.md` and `package/package.json`
changed in each package. All 44 other archive files, including all Angular
bundles, type declarations, source maps, native Android code and licenses,
were byte-identical.

All 13 production library builds and the production demo built on the local
Angular 22.3.3 workspace; the existing demo stylesheet budget warning
remained. The independent packed Angular 22.0.0 consumer passed with Node 24
and npm 11.21.3, including the exact transitive dependency tree and public
imports. The first invocation through `npm exec -- node` selected a Node 27
prerelease and failed; the replacement npm script uses the active Node
runtime. The local browser test invocation could not launch Chromium because
its installed wrapper pointed to a missing binary. The hosted browser and
Android jobs remain the regression gate; no new physical-device validation
has been claimed.

```bash
cmp documentation/BACKUP-UI-SUITE-22.3.1-SHA256SUMS "$release_dir/SHA256SUMS"
```

If a clean rebuild differs, investigate before publishing and retain the
checksum manifest from the exact approved archives.

The existing packer builds with the Angular 22.0.0 compiler and ng-packagr.
The README verifier checks archive root README equality to the source, package
identities, exact intra-suite dependencies, documentation homepages and absence
of a required Zone.js dependency. It emits the exact tarballs' SHA-256 manifest.
The `packed-backup-suite` CI job also uploads a `backup-suite-release-packages`
artifact with the four verified archives and its own SHA256SUMS. Use the
archives and manifest from the same build: never substitute a different
archive after checksums have been verified.

## Publish directly to the public registry

Wait for the release validation jobs to pass and use your already
authenticated WSL2 npm session. Confirm that each 22.3.1 version is absent
from the public registry; a deterministic version-not-found response is
expected before publication. Do not treat authentication or connectivity
failures as proof that a version is free.

```bash
npm whoami --registry=https://registry.npmjs.org/
for pkg in backup-core dropbox-sync manual-backup backup-ui; do
  npm view "@ng-ar/$pkg@22.3.1" version --registry=https://registry.npmjs.org/
done
```

Publish dependencies first, then the combined package. Use normal
`npm publish` (not `npm stage publish`) when the account and package policies
permit direct publishing. Complete any required 2FA in the authenticated
session. Publishing the verified tarballs preserves their exact contents.

```bash
(
  set -e
  release_dir=dist/backup-suite-release-22.3.1
  (cd "$release_dir" && sha256sum -c SHA256SUMS)
  node scripts/verify-backup-readmes.mjs "$release_dir"
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    npm publish "$release_dir/ng-ar-$pkg-22.3.1.tgz" \
      --access public --tag latest --registry=https://registry.npmjs.org/
  done
)
```

If any version already exists or publication fails, stop and verify the
registry state before continuing with the remaining versions. If direct
publication is disallowed or the CLI silently stages the release, stop and
review the npm account policy; do not disable security controls or repeatedly
publish new patch versions solely to force a README refresh.

## Verify registry contents and README rendering

After all four packages have published and registry propagation completes:

```bash
release_dir=dist/backup-suite-release-22.3.1
node scripts/verify-backup-readmes.mjs "$release_dir" --registry
```

This checks the latest version, the SHA-512 integrity against the local
archive, and the actual public registry README filename and text. Also
download the four published tarballs and compare them to the release manifest:

```bash
(
  set -e
  manifest="$PWD/dist/backup-suite-release-22.3.1/SHA256SUMS"
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    npm pack "@ng-ar/$pkg@22.3.1" --pack-destination "$work" \
      --registry=https://registry.npmjs.org/
  done
  cd "$work"
  sha256sum -c "$manifest"
)
```

Independently inspect the rendered **Readme** tab for every package; the
registry may contain documentation even when the npm website does not render
it. Check 22.3.1 is shown and the detailed install/configuration sections are
visible:

- [Backup Core](https://www.npmjs.com/package/@ng-ar/backup-core/v/22.3.1)
- [Dropbox Sync](https://www.npmjs.com/package/@ng-ar/dropbox-sync/v/22.3.1)
- [Manual Backup](https://www.npmjs.com/package/@ng-ar/manual-backup/v/22.3.1)
- [Backup UI](https://www.npmjs.com/package/@ng-ar/backup-ui/v/22.3.1)

If the website still reports a missing README with a valid archive or
registry metadata, contact [npm Support](https://www.npmjs.com/support)
for reindexing rather than release another identical patch.

Once verification is complete, update the major-specific tag:

```bash
(
  set -e
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    npm dist-tag add "@ng-ar/$pkg@22.3.1" angular-22 \
      --registry=https://registry.npmjs.org/
  done
)
```

For CardNest and other combined consumers, declare only
`@ng-ar/backup-ui@22.3.1` as the suite dependency, with the documented peers.
The engines are installed at exact matching versions.
