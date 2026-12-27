#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply the exact packed fixture debug APK}"
root=${DROPBOX_TRACE_DIR:-$(mktemp -d)}
mkdir -p "$root"
timeout 45s adb install -r "$apk"
run_probe() {
  local mode=$1 legacy=$2 expected=$3 mib=$4 deadline pid previous='' trace
  trace="$root/api35-manual-benchmark-$mode.log"
  timeout 10s adb shell am force-stop io.ngar.dropboxfixture
  timeout 10s adb shell am start -n io.ngar.dropboxfixture/.WorkerActivity --ez manual_benchmark true \
    --ez legacy_manual_benchmark "$legacy" --ei legacy_manual_mib "$mib"
  deadline=$((SECONDS + 420))
  while (( SECONDS < deadline )); do
    pid=$(timeout 8s adb shell pidof io.ngar.dropboxfixture | tr -d '\r' || true)
    if [[ "$pid" =~ ^[0-9]+$ ]]; then
      if [[ -n "$previous" && "$pid" != "$previous" ]]; then break; fi
      previous=$pid
      timeout 8s adb logcat --pid "$pid" -d -v raw -s BackupManualBenchmark:I '*:S' > "$trace" || true
      if grep -q '^failed ' "$trace"; then cat "$trace"; return 1; fi
      if grep -q '^pass$' "$trace"; then
        cat "$trace"
        test "$(grep -c '^{.*"restoredSha256"' "$trace")" -eq "$expected"
        return
      fi
    elif [[ -n "$previous" ]]; then
      break
    fi
    sleep 4
  done
  if [[ -f "$trace" ]]; then cat "$trace"; fi
  echo "The synthetic Android $mode benchmark did not complete within its process or deadline" >&2
  return 1
}

status=0
run_probe file false 6 8 || status=1
run_probe legacy-compatibility true 1 8 || status=1
if [[ ${BACKUP_LEGACY_STRESS:-0} == 1 ]]; then
  run_probe legacy-stress true 1 64 || status=1
fi
exit "$status"
