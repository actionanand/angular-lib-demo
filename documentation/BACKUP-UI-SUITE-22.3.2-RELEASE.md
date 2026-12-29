# Backup Suite 22.3.2 release candidate

This candidate adds optional encrypted-only restore, manual restore extension
filtering and support for published native Maven 1.6.1. It retains all four
packages and the Dropbox headless secondary entry point. See
[the migration guide](BACKUP-UI-SUITE-22.3.2-MIGRATION.md) and
[validation report](BACKUP-UI-SUITE-VALIDATION.md).

## Prepare and verify

Run in a clean Linux checkout with the pinned Node version. Confirm the
platform command reports `linux`.

```sh
git fetch origin feature/backup-suite-maven-1-6-1
git switch --track origin/feature/backup-suite-maven-1-6-1
node -p process.platform
npm ci
npm run validate
npm audit --omit=dev
npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
node scripts/verify-backup-readmes.mjs dist > dist/SHA256SUMS
(cd dist && sha256sum -c SHA256SUMS)
npm run test:backup-packed -- dist
```

The packaging script builds against Angular 22.0.0 and packs the exact output
directories. Archive review compares each root README byte for byte with
its source, loads the package manifest and verifies the expected dependencies
and archive entries. For reproducibility, build again in fresh package
staging and compare all four SHA-256 values. Keep the candidate tarballs and
manifest together. See the [reviewed SHA-256 manifest](BACKUP-UI-SUITE-22.3.2-SHA256SUMS).

The 22.3.0/22.3.1 incident involved distinct artefacts and registry metadata.
A tarball can contain a complete README while the full package metadata
served by the npm registry has a missing README field. The previous release
audit found the staged-publish placeholder `0.0.0-stage` and inconsistent
top-level README metadata. Follow [the original audit](BACKUP-UI-SUITE-22.3.1-RELEASE.md)
and [the npm CLI discussion](https://github.com/npm/cli/issues/9405) for the
observed behavior. The [validation report](BACKUP-UI-SUITE-VALIDATION.md#historical-npm-readme-investigation)
records a new inspection of the eight published archives and current registry
metadata. Verify the website, the full packument and the archive independently.

## Proposed publication after approval

Check version availability and authenticate with an authorized release
account. Publish the four reviewed tarballs in dependency order. The shell
exits at the first failed check or publish, leaving later packages unpublished.

```sh
(
  set -eu
  registry=https://registry.npmjs.org/
  release_dir=/path/to/reviewed/archives
  npm whoami --registry="$registry"
  (cd "$release_dir" && sha256sum -c SHA256SUMS)
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    npm publish "$release_dir/ng-ar-$pkg-22.3.2.tgz" --access public --tag latest --registry="$registry"
  done
)
```

Use direct approved publication to preserve the packed files. Stop if a
version, registry or account differs from the reviewed release.

## Verify the public registry and README tabs

After all four are available, run the registry checker against the original
archives, download the live tarballs and compare their checksums and integrity.
Check the version and distribution tag, verify the full npm metadata includes
the matching README and filename, and visually confirm each public npm README
tab renders. Install only `@ng-ar/backup-ui@22.3.2` in a fresh consumer and
confirm exactly one resolved version of each engine.

```sh
node scripts/verify-backup-readmes.mjs "$release_dir" --registry
npm ls @ng-ar/backup-ui @ng-ar/backup-core @ng-ar/dropbox-sync @ng-ar/manual-backup
```

If the archive, full metadata or website diverge, preserve the evidence and
use the registry support path in the previous release audit. A listing refresh
alone does not authorize another release.
