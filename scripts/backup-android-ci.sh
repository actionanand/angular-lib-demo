#!/usr/bin/env bash
set -euo pipefail

debug=${1:?Supply the debug fixture APK}
release=${2:?Supply the minified fixture APK}
status=0
if [[ ${3:-} == --headless ]]; then
  bash scripts/dropbox-android-headless.sh "$debug" debug || status=1
  bash scripts/dropbox-android-headless.sh "$release" minified || status=1
  exit "$status"
fi
if [[ "$release" == --optional ]]; then
  if [[ ${RUN_ENROLLED_BIOMETRICS:-0} == 1 ]]; then
    node scripts/backup-manual-document-review.mjs "$debug" --biometrics || status=1
  fi
  if [[ ${RUN_RECEIPT_BENCHMARK:-0} == 1 ]]; then
    node scripts/backup-manual-document-review.mjs "$debug" --large-receipts || status=1
  fi
  if [[ ${RUN_LEGACY_HEAP_STRESS:-0} == 1 ]]; then
    bash scripts/backup-manual-android-benchmark.sh "$debug" --legacy-stress || status=1
  fi
  exit "$status"
fi
bash scripts/dropbox-android-smoke.sh "$debug" || status=1
bash scripts/dropbox-android-smoke.sh "$release" || status=1
if [[ ${BACKUP_BENCHMARK_TRIAL:-} == 1 ]]; then
  node scripts/backup-manual-document-review.mjs "$debug" || status=1
  bash scripts/backup-manual-android-benchmark.sh "$debug" || status=1
  node scripts/backup-manual-document-review.mjs "$debug" --receipt-smoke || status=1
fi
exit "$status"
