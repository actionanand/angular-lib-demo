#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply the exact packed fixture debug APK}"
root=${DROPBOX_TRACE_DIR:-$(mktemp -d)}
mkdir -p "$root"
timeout 45s adb install -r "$apk"
timeout 10s adb shell am force-stop io.ngar.dropboxfixture
timeout 10s adb shell am start -n io.ngar.dropboxfixture/.WorkerActivity --ez manual_benchmark true
trace="$root/api35-manual-benchmark.log"
deadline=$((SECONDS + 420))
while (( SECONDS < deadline )); do
  pid=$(timeout 8s adb shell pidof io.ngar.dropboxfixture | tr -d '\r' || true)
  if [[ "$pid" =~ ^[0-9]+$ ]]; then
    timeout 8s adb logcat --pid "$pid" -d -v raw -s BackupManualBenchmark:I '*:S' > "$trace" || true
    if grep -q '^failed ' "$trace"; then cat "$trace"; exit 1; fi
    if grep -q '^pass$' "$trace"; then
      cat "$trace"
      test "$(grep -c '^{.*"restoredSha256"' "$trace")" -eq 7
      exit
    fi
  fi
  sleep 4
done
if [[ -f "$trace" ]]; then cat "$trace"; fi
echo 'The synthetic Android file benchmark exceeded 420 seconds' >&2
exit 1
