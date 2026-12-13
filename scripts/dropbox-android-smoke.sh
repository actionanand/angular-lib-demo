#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply an APK from the isolated Dropbox fixture}"
app="${2:-io.ngar.dropboxfixture}"
test -f "$apk"
adb install -r "$apk"
adb shell pm clear "$app"

wait_for_result() {
  local expected="$1" hierarchy
  for attempt in {1..30}; do
    if timeout 12s adb shell uiautomator dump /sdcard/ng-ar-dropbox-fixture.xml >/dev/null 2>&1 &&
        hierarchy="$(adb shell cat /sdcard/ng-ar-dropbox-fixture.xml 2>/dev/null)"; then
      if [[ "$hierarchy" == *"$expected"* ]]; then
        echo "$expected"
        return 0
      fi
      if [[ "$hierarchy" == *DROPBOX_FIXTURE_FAIL* ]]; then
        grep -o 'DROPBOX_FIXTURE_FAIL[^"]*' <<< "$hierarchy" >&2
        return 1
      fi
      if [[ "$hierarchy" == *"This app requires a WebView to work"* ]]; then
        echo "Fixture blocked by an unavailable or unsupported System WebView" >&2
        return 1
      fi
    fi
    sleep 2
  done
  echo "No Dropbox fixture result was visible for $expected" >&2
  printf '%s\n' "${hierarchy:-No UI hierarchy}" >&2
  adb logcat -d -t 60 AndroidRuntime:E chromium:E '*:S' >&2 || true
  return 1
}

adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"
wait_for_result DROPBOX_RESTART_REQUIRED
adb shell am force-stop "$app"
adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"
wait_for_result DROPBOX_FIXTURE_PASS
adb shell am force-stop "$app"
adb shell am start -n "$app/io.ngar.dropboxfixture.WorkerActivity"
wait_for_result DROPBOX_WORKER_PASS
