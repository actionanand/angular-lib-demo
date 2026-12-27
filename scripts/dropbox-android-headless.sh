#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply the exact packed fixture APK}"
variant=${2:-debug}
[[ "$variant" == debug || "$variant" == minified ]]
root=${DROPBOX_TRACE_DIR:-$(mktemp -d)}
mkdir -p "$root"
timeout 30s adb install -r "$apk"
timeout 10s adb shell am force-stop io.ngar.dropboxfixture
timeout 10s adb shell dumpsys webviewupdate > "$root/api26-webview.txt"
epoch=$(timeout 10s adb shell cat /proc/uptime | awk '{printf "%.0f", $1 * 1000}')
timeout 10s adb shell am start -n io.ngar.dropboxfixture/.WorkerActivity --ez large_file true
deadline=$((SECONDS + 180))
trace="$root/api26-headless-$variant.log"
while (( SECONDS < deadline )); do
  pid=$(timeout 8s adb shell pidof io.ngar.dropboxfixture | tr -d '\r' || true)
  if [[ "$pid" =~ ^[0-9]+$ ]]; then
    timeout 8s adb logcat --pid "$pid" -d -s DropboxFixture:I '*:S' > "$trace" || true
    if grep -q 'large_file_failed' "$trace"; then cat "$trace"; exit 1; fi
    if grep -q 'large_file_pass stored_bytes=' "$trace" && awk -v epoch="$epoch" '
      /event=large_file_connect/ { split($NF, time, "="); if (time[2] >= epoch) fresh = 1 }
      END { exit !fresh }' "$trace"; then
      cat "$trace"
      exit 0
    fi
  fi
  sleep 3
done
if [[ -f "$trace" ]]; then cat "$trace"; fi
echo 'The API 26 large-file fixture did not complete within 180 seconds' >&2
exit 1
