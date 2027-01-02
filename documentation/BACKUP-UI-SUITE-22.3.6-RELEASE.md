# Backup UI Suite 22.3.6 release candidate

Base: 22.3.5 candidate, with both Android bridges pinned to Maven Central 1.6.3. This is a build/pack-only update at the maintainer's request, not full integration validation. No npm publish, merge or Pages deployment is implied by preparing this branch.

## WSL2 — generate the four packages

Use Linux Node 24.24.0 (see `.nvmrc`). From WSL2:

```sh
cd /mnt/c/AR_Files/code/libraries/angular-lib-demo
git fetch origin feature/backup-suite-maven-1-6-3
git switch feature/backup-suite-maven-1-6-3 || git switch --track origin/feature/backup-suite-maven-1-6-3
git merge --ff-only origin/feature/backup-suite-maven-1-6-3
git status --short --branch
node -v
npm -v
```

Use a clean Linux filesystem export so WSL mounted Windows file modes do not change tarball hashes. The pack script installs its own isolated Angular 22.0.0 build dependencies and builds only the four selected libraries. No full test suite is run.

```sh
(
  set -euo pipefail
  test -z "$(git status --porcelain)"
  repo=$(pwd)
  stage=$(mktemp -d /tmp/ng-ar-22.3.6.XXXXXXXX)
  trap 'rm -r -- "$stage"' EXIT
  git archive HEAD | tar -x -C "$stage"
  cd "$stage"
  npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
  node scripts/verify-backup-readmes.mjs dist > dist/SHA256SUMS
  (cd dist && sha256sum -c SHA256SUMS)
  reference=documentation/BACKUP-UI-SUITE-22.3.6-SHA256SUMS
  if [ -f "$reference" ]; then cmp "$reference" dist/SHA256SUMS; fi
  release_dir="$repo/dist/backup-suite-22.3.6/packages"
  mkdir -p "$release_dir"
  cp dist/ng-ar-*-22.3.6.tgz dist/SHA256SUMS "$release_dir/"
)
```

The verifier checks README content, exact sibling versions, public exports, package contents and both Android Gradle pins. See the previous [22.3.5 release guide](BACKUP-UI-SUITE-22.3.5-RELEASE.md) for optional full validation and deployment steps. Do not treat packaging alone as Android or live Dropbox validation.

## Publish when ready

This publishes the exact reviewed archives; no test or rebuild occurs during this step. The four package versions are immutable. If any publish fails, reconcile existing npm versions and their tarball bytes before continuing.

```sh
(
  set -euo pipefail
  registry=https://registry.npmjs.org
  release_dir=dist/backup-suite-22.3.6/packages
  npm whoami --registry="$registry"
  (cd "$release_dir" && sha256sum -c SHA256SUMS)
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    code=$(curl -sS -o /dev/null -w '%{http_code}' "$registry/@ng-ar%2f$pkg/22.3.6")
    test "$code" = 404
  done
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    npm publish "$release_dir/ng-ar-$pkg-22.3.6.tgz" --access public --tag angular-22 --registry="$registry"
  done
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    archive="ng-ar-$pkg-22.3.6.tgz"
    expected=$(sha256sum < "$release_dir/$archive")
    published_url=$(npm view "@ng-ar/$pkg@22.3.6" dist.tarball --registry="$registry")
    actual=$(curl -fsSL "$published_url" | sha256sum)
    test "$expected" = "$actual"
  done
  for pkg in backup-core dropbox-sync manual-backup backup-ui; do
    npm dist-tag add "@ng-ar/$pkg@22.3.6" latest --registry="$registry"
  done
)
node scripts/verify-backup-readmes.mjs dist/backup-suite-22.3.6/packages --registry
```

After publishing, inspect all four npm Readme tabs separately. In CardNest, install only the direct `@ng-ar/backup-ui@22.3.6` suite dependency, sync Capacitor Android and rebuild. See the [migration guide](BACKUP-UI-SUITE-22.3.6-MIGRATION.md).
