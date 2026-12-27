#!/usr/bin/env bash
set -euo pipefail

debug=${1:?Supply the debug fixture APK}
release=${2:?Supply the minified fixture APK}
status=0
bash scripts/dropbox-android-smoke.sh "$debug" || status=1
bash scripts/dropbox-android-smoke.sh "$release" || status=1
if [[ ${BACKUP_BENCHMARK_TRIAL:-} == 1 && $status == 0 ]]; then
  node scripts/backup-manual-document-review.mjs "$debug" || status=1
  bash scripts/backup-manual-android-benchmark.sh "$debug" || status=1
fi
exit "$status"
