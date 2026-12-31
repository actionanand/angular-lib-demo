# Backup UI Suite 22.3.5 release candidate

## Review in WSL2

From the repository root, use the pinned Linux Node version. For an existing
local feature branch, use `git switch fix/backup-suite-22-3-5` and fast-forward
it with `git merge --ff-only origin/fix/backup-suite-22-3-5`.

```sh
git fetch origin main fix/backup-suite-22-3-5
git switch --track origin/fix/backup-suite-22-3-5
git status --short --branch
git rev-parse HEAD origin/fix/backup-suite-22-3-5
git diff --check origin/main...HEAD
node -p process.platform
npm ci
npx playwright install chromium
npm run validate
npm audit --omit=dev
```

Build release archives from a clean export on the WSL Linux filesystem. A
checkout mounted under `/mnt/c` can report documentation and Android sources
as executable, which changes npm archive hashes. The export preserves the
tracked file modes used by hosted CI.

```sh
(
  set -euo pipefail
  repo=$(pwd)
  stage=$(mktemp -d /tmp/ng-ar-22.3.5.XXXXXXXX)
  trap 'rm -r -- "$stage"' EXIT
  git archive HEAD | tar -x -C "$stage"
  cd "$stage"
  npm run pack:libs -- backup-core dropbox-sync manual-backup backup-ui
  release_dir="$repo/dist/backup-suite-22.3.5/packages"
  mkdir -p "$release_dir"
  manifest=documentation/BACKUP-UI-SUITE-22.3.5-SHA256SUMS
  node scripts/verify-backup-readmes.mjs dist > dist/SHA256SUMS
  cmp "$manifest" dist/SHA256SUMS
  (cd dist && sha256sum -c SHA256SUMS)
  cp dist/ng-ar-*-22.3.5.tgz dist/SHA256SUMS "$release_dir/"
  cd "$repo"
  npm run test:backup-packed -- "$release_dir"
)
```

The release job compares the root `package/README.md` byte for byte with the
source, checks package metadata and native assets, and checks the committed
SHA-256 manifest. Independently rebuild the tarballs and compare hashes before
review. The combined consumer installs all four archives through one direct
suite dependency.

Validate the exact candidate commit with the mandatory jobs in the Dropbox
Sync Android fixture workflow. Run the focused browser journal regressions
first with `npx ng test dropbox-sync --watch=false` after building the suite
libraries. Compare hosted release archives against the committed manifest.
This browser-recovery follow-up uses the earlier candidate's enrolled
biometric and large WebView results as historical evidence. Rerun those
optional workflows when a candidate changes the relevant native paths.

## Proposed merge and demo deployment after approval

Use the approved pull request and verify that its head matches the tested
candidate. A merge into `main` and a Pages deployment are separate approvals.
The Pages source must be configured for GitHub Actions before the approved
fast-forward to `main-github` triggers deployment.

```sh
gh pr merge fix/backup-suite-22-3-5 --merge --match-head-commit "$approved_sha"
git fetch origin main main-github
git switch main-github
git merge --ff-only origin/main-github
git merge --ff-only origin/main
git push origin main-github
```

## Proposed publication after explicit approval

Use direct publication of the reviewed tarballs. Check the configured account,
the archive hashes and HTTP 404 for all four exact versions before the first
publish. If any command fails, stop and reconcile the registry state before
continuing. The order is Backup Core, Dropbox Sync, Manual Backup and Backup UI.

```sh
(
  set -euo pipefail
  registry=https://registry.npmjs.org
  release_dir=dist/backup-suite-22.3.5/packages
  npm whoami --registry="$registry"
  (cd "$release_dir" && sha256sum -c SHA256SUMS)
  for package in backup-core dropbox-sync manual-backup backup-ui; do
    code=$(curl -sS -o /dev/null -w '%{http_code}' "$registry/@ng-ar%2f$package/22.3.5")
    test "$code" = 404
  done
  for package in backup-core dropbox-sync manual-backup backup-ui; do
    npm publish "$release_dir/ng-ar-$package-22.3.5.tgz" --access public --tag angular-22 --registry="$registry"
  done
  for package in backup-core dropbox-sync manual-backup backup-ui; do
    archive="ng-ar-$package-22.3.5.tgz"
    expected=$(sha256sum < "$release_dir/$archive")
    published_url=$(npm view "@ng-ar/$package@22.3.5" dist.tarball --registry="$registry")
    actual=$(curl -fsSL "$published_url" | sha256sum)
    test "$expected" = "$actual"
  done
  for package in backup-core dropbox-sync manual-backup backup-ui; do
    npm dist-tag add "@ng-ar/$package@22.3.5" latest --registry="$registry"
  done
)
```

After publication, compare the public tarball bytes and integrity with the
committed manifest. Verify the full npm package metadata and inspect the four
npm website README tabs separately. `npm view` version metadata alone cannot
confirm README rendering. If the exact archive contains the README and the
registry metadata or website omits it, preserve the evidence and contact
[npm Support](https://www.npmjs.com/support). See the
[22.3.1 release audit](BACKUP-UI-SUITE-22.3.1-RELEASE.md) for the earlier
staged-publishing issue.

```sh
node scripts/verify-backup-readmes.mjs dist/backup-suite-22.3.5/packages --registry
```
