#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply an APK from the isolated Dropbox fixture}"
app="${2:-io.ngar.dropboxfixture}"
test -f "$apk"

startup=${DROPBOX_TIMEOUT_STARTUP:-90}
prepared=${DROPBOX_TIMEOUT_PREPARED:-90}
restore=${DROPBOX_TIMEOUT_RESTORE:-200}
interop=${DROPBOX_TIMEOUT_INTEROP:-150}
review=${DROPBOX_TIMEOUT_REVIEW:-60}
confirm=${DROPBOX_TIMEOUT_CONFIRM:-180}
restart=${DROPBOX_TIMEOUT_RESTART:-45}
cold=${DROPBOX_TIMEOUT_COLD:-180}
worker=${DROPBOX_TIMEOUT_WORKER:-150}
for seconds in "$startup" "$prepared" "$restore" "$interop" "$review" "$confirm" "$restart" "$cold" "$worker"; do
  if [[ ! "$seconds" =~ ^[1-9][0-9]{0,2}$ ]] || (( seconds < 15 || seconds > 600 )); then
    echo "Stage timeout must be an integer between 15 and 600 seconds" >&2
    exit 2
  fi
done

trace_dir=${DROPBOX_TRACE_DIR:-$(mktemp -d)}
mkdir -p "$trace_dir"
trace_file=$(mktemp "$trace_dir/$(basename "$apk").XXXXXX")
echo "Sanitized fixture trace $trace_file"

# CLOCK_BOOTTIME matches Android elapsedRealtime. Exclude traces from earlier APK runs
# without clearing the emulator's system log.
epoch=$(timeout 10s adb shell cat /proc/uptime | awk '{printf "%.0f", $1 * 1000}')
collect_trace() {
  timeout 8s adb logcat -d -v threadtime DropboxFixture:I '*:S' | awk -v epoch="$epoch" '
    $0 ~ /^[0-9-]+ [0-9:.]+ +[0-9]+ +[0-9]+ I DropboxFixture *: event=[a-z_]+ elapsed_ms=[0-9]+[[:space:]]*$/ {
      split($NF, elapsed, "=")
      if (elapsed[2] >= epoch) print
    }
  ' > "$trace_file"
}

printed=0
print_trace() {
  local count
  count=$(wc -l < "$trace_file")
  if (( count > printed )); then
    tail -n "+$((printed + 1))" "$trace_file"
    printed=$count
  fi
}

diagnose() {
  local code="$1" pid
  if (( code == 0 )); then return; fi
  collect_trace || true
  print_trace
  # Retain only the WebView availability line and fixed categories for this fixture process.
  timeout 8s adb shell dumpsys webviewupdate | awk '/Current WebView package/ {
    if ($0 ~ /is null/) print "WebView provider absent"
    else print "WebView provider present"
  }' | tee -a "$trace_file" || true
  pid=$(timeout 8s adb shell pidof "$app" | tr -d '' || true)
  if [[ "$pid" =~ ^[0-9]+$ ]]; then
    timeout 8s adb logcat -d --pid="$pid" -v threadtime AndroidRuntime:E chromium:E '*:S' | awk '
      /AndroidRuntime.*FATAL EXCEPTION/ {print "Fixture process AndroidRuntime fatal exception"}
      /chromium.*CONSOLE/ {print "Fixture process Chromium console error"}
      /chromium.*crash/ {print "Fixture process Chromium crash"}
    ' | sort -u | tee -a "$trace_file" || true
  fi
}
trap 'diagnose "$?"' EXIT

wait_for_marker() {
  local marker="$1" budget="$2" deadline=$((SECONDS + $2))
  printf 'Waiting for %s (up to %ss)\n' "$marker" "$budget"
  while (( SECONDS < deadline )); do
    if collect_trace; then
      print_trace
      if grep -q 'event=fixture_fail ' "$trace_file"; then
        echo "Fixture reported a failure before $marker" >&2
        return 1
      fi
      if grep -q "event=$marker " "$trace_file"; then return 0; fi
    fi
    sleep 2
  done
  printf 'Stage timed out after %ss waiting for %s\n' "$budget" "$marker" >&2
  return 1
}

timeout 45s adb install -r "$apk"
timeout 15s adb shell pm clear "$app"
webview=$(timeout 10s adb shell dumpsys webviewupdate)
if [[ "$webview" == *'Current WebView package is null'* ]]; then
  echo "Fixture blocked by an unavailable System WebView" >&2
  exit 1
fi

timeout 15s adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"
wait_for_marker first_start "$startup"
wait_for_marker negative_done "$prepared"
wait_for_marker restore_done "$restore"
wait_for_marker interop_done "$interop"
wait_for_marker reset_review_end "$review"
wait_for_marker reset_confirm_end "$confirm"
wait_for_marker restart_required "$restart"
echo DROPBOX_RESTART_REQUIRED

timeout 15s adb shell am force-stop "$app"
timeout 15s adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"
wait_for_marker fixture_pass "$cold"
echo DROPBOX_FIXTURE_PASS

timeout 15s adb shell am force-stop "$app"
timeout 15s adb shell am start -n "$app/io.ngar.dropboxfixture.WorkerActivity" --ei timeout_seconds "$worker"
wait_for_marker worker_pass "$worker"
echo DROPBOX_WORKER_PASS
