#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply an APK from the isolated Dropbox fixture}"
app="${2:-io.ngar.dropboxfixture}"
test -f "$apk"

startup=${DROPBOX_TIMEOUT_STARTUP:-90}
initial=${DROPBOX_TIMEOUT_INITIAL:-360}
prepared=${DROPBOX_TIMEOUT_PREPARED:-90}
restore=${DROPBOX_TIMEOUT_RESTORE:-200}
interop=${DROPBOX_TIMEOUT_INTEROP:-150}
review=${DROPBOX_TIMEOUT_REVIEW:-60}
confirm=${DROPBOX_TIMEOUT_CONFIRM:-180}
restart=${DROPBOX_TIMEOUT_RESTART:-45}
cold=${DROPBOX_TIMEOUT_COLD:-180}
worker=${DROPBOX_TIMEOUT_WORKER:-180}
for seconds in "$initial" "$startup" "$prepared" "$restore" "$interop" "$review" "$confirm" "$restart" "$cold" "$worker"; do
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
  # The process can already be gone after an Android foreground-service crash.
  timeout 8s adb logcat -d -v monotonic AndroidRuntime:E ActivityManager:W '*:S' | awk -v epoch="$epoch" -v app="$app" '
    int($1 * 1000) >= epoch && index($0, app) && /BackupTransferService/ {
      if (/ForegroundServiceDidNotStartInTimeException/) print "Maven backup foreground service missed startForeground deadline"
      if (/still waiting for start foreground/) print "Android stopped the Maven backup service before foreground promotion"
    }
  ' | sort -u | tee -a "$trace_file" || true
  pid=$(timeout 8s adb shell pidof "$app" | tr -d '' || true)
  if [[ "$pid" =~ ^[0-9]+$ ]]; then
    timeout 8s adb logcat -d --pid="$pid" -v threadtime AndroidRuntime:E chromium:E '*:S' | awk '
      /AndroidRuntime.*FATAL EXCEPTION/ {print "Fixture process AndroidRuntime fatal exception"}
      /chromium.*CONSOLE/ {print "Fixture process Chromium console error"}
      /chromium.*crash/ {print "Fixture process Chromium crash"}
    ' | sort -u | tee -a "$trace_file" || true
  fi
}

summarize() {
  awk '
    /event=(reset_review|reset_confirm|recovery_snapshot|recovery_encode|recovery_envelope|recovery_upload|recovery_verify|cached_state|remote_change|restart_persist|renewed_review|renewed_confirm)_(begin|end|rejected) / {
      split($(NF - 1), event, "=")
      split($NF, elapsed, "=")
      step = event[2]
      sub(/_(begin|end|rejected)$/, "", step)
      if (event[2] ~ /_begin$/) {
        starts[step] = elapsed[2]
      } else if (step in starts) {
        printf "%s %s %d ms\n", step, event[2] ~ /_rejected$/ ? "rejected" : "completed", elapsed[2] - starts[step]
        delete starts[step]
      }
    }
    END {for (step in starts) print step, "started, completion missing"}
  ' "$trace_file" | tee "$trace_file.summary"
}
trap 'diagnose "$?"; summarize' EXIT

wait_for_marker() {
  local marker="$1" start=$SECONDS deadline=$((SECONDS + $2)) last
  if [[ -n "${3:-}" ]] && (( $3 < deadline )); then deadline=$3; fi
  printf 'Waiting for %s (up to %ss)\n' "$marker" "$((deadline > start ? deadline - start : 0))"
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
  last=$(tail -n 1 "$trace_file")
  printf 'Stage timed out after %ss waiting for %s. Last trace: %s\n' \
    "$((SECONDS - start))" "$marker" "${last:-none}" >&2
  return 1
}

timeout 45s adb install -r "$apk"
timeout 15s adb shell pm clear "$app"
if [[ "${DROPBOX_FIXTURE_NOTIFICATION_GRANT:-0}" == 1 ]]; then
  timeout 10s adb shell pm grant "$app" android.permission.POST_NOTIFICATIONS
fi
webview=$(timeout 10s adb shell dumpsys webviewupdate)
if [[ "$webview" == *'Current WebView package is null'* ]]; then
  echo "Fixture blocked by an unavailable System WebView" >&2
  exit 1
fi

initial_deadline=$((SECONDS + initial))
timeout 15s adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"
wait_for_marker first_start "$startup" "$initial_deadline"
wait_for_marker negative_done "$prepared" "$initial_deadline"
wait_for_marker restore_done "$restore" "$initial_deadline"
wait_for_marker interop_done "$interop" "$initial_deadline"
wait_for_marker reset_review_end "$review" "$initial_deadline"
wait_for_marker reset_confirm_end "$confirm" "$initial_deadline"
wait_for_marker restart_required "$restart" "$initial_deadline"
echo DROPBOX_RESTART_REQUIRED

timeout 15s adb shell am force-stop "$app"
timeout 15s adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"
wait_for_marker fixture_pass "$cold"
echo DROPBOX_FIXTURE_PASS

timeout 15s adb shell am force-stop "$app"
worker_options=()
api=$(timeout 10s adb shell getprop ro.build.version.sdk | tr -d '\r')
if (( api >= 33 )); then
  timeout 10s adb shell pm grant "$app" android.permission.POST_NOTIFICATIONS
  worker_options=(--ez verify_waiting_notices true)
fi
timeout 15s adb shell am start -n "$app/io.ngar.dropboxfixture.WorkerActivity" --ei timeout_seconds "$worker" "${worker_options[@]}"
if (( api >= 33 )); then wait_for_marker recovered_waiting_pass "$worker"; fi
wait_for_marker worker_pass "$worker"
echo DROPBOX_WORKER_PASS
