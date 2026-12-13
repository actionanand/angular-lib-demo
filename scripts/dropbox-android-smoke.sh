#!/usr/bin/env bash
set -euo pipefail

apk="${1:?Supply the debug APK from the isolated Dropbox fixture}"
app="${2:-io.ngar.dropboxfixture}"
test -f "$apk"
adb install -r "$apk"
adb shell am start -n "$app/io.ngar.dropboxfixture.MainActivity"

for attempt in {1..12}; do
  if timeout 15s adb shell uiautomator dump /sdcard/ng-ar-dropbox-fixture.xml >/dev/null 2>&1; then
    hierarchy="$(adb shell cat /sdcard/ng-ar-dropbox-fixture.xml)"
    if [[ "$hierarchy" == *DROPBOX_FIXTURE_PASS* ]]; then
      echo "Dropbox Android smoke test passed"
      exit 0
    fi
    if [[ "$hierarchy" == *DROPBOX_FIXTURE_FAIL* ]]; then
      grep -o 'DROPBOX_FIXTURE_FAIL[^"]*' <<< "$hierarchy"
      exit 1
    fi
    if [[ "$hierarchy" == *"This app requires a WebView to work"* ]]; then
      echo "Fixture blocked by an unavailable or unsupported System WebView" >&2
      exit 1
    fi
  fi
  sleep 2
done

echo "No Dropbox fixture result was visible" >&2
exit 1
