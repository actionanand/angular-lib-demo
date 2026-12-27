#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

# The CI compiler matches the native fixture. An explicit local compiler can
# be selected for offline development without altering the CI baseline.
if [[ -z "${KOTLINC:-}" ]]; then
  version=2.4.20
  archive="$work/kotlin-compiler.zip"
  curl --fail --silent --show-error --location --retry 3 \
    "https://github.com/JetBrains/kotlin/releases/download/v$version/kotlin-compiler-$version.zip" \
    --output "$archive"
  printf '%s  %s\n' '59e9ca74c7904ef2c122b12114937673ccce68de820a663f0ed66ccf8799e0b7' "$archive" | sha256sum --check
  unzip -q "$archive" -d "$work"
  KOTLINC="$work/kotlinc/bin/kotlinc"
fi

native="$root/projects/manual-backup"
"$KOTLINC" \
  "$native/android/src/main/java/io/github/actionanand/ngar/manualbackup/ManualDocumentLifecycle.kt" \
  "$native/android/src/main/java/io/github/actionanand/ngar/manualbackup/ManualFileStaging.kt" \
  "$native/android/src/main/java/io/github/actionanand/ngar/manualbackup/ManualBackupWorkspace.kt" \
  "$native/testing/android/ManualDocumentLifecycleChecks.kt" \
  "$native/testing/android/ManualFileStagingChecks.kt" \
  "$native/testing/android/ManualBackupWorkspaceChecks.kt" \
  -include-runtime -d "$work/manual-document-lifecycle.jar"
java -jar "$work/manual-document-lifecycle.jar"
