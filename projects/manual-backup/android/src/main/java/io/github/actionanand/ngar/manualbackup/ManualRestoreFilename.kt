package io.github.actionanand.ngar.manualbackup

import java.util.Locale

internal fun isSafeManualBackupFilename(name: String): Boolean =
    name.length in 1..180 && name.any { it != '.' } &&
        name.none { it == '/' || it == '\\' || it.isISOControl() ||
            it in '\u202a'..'\u202e' || it in '\u2066'..'\u2069' }

internal fun isAllowedRestoreFilename(name: String?, extensions: Set<String>): Boolean {
    if (name == null || !isSafeManualBackupFilename(name) || name.trim() != name) return false
    val dot = name.indexOf('.')
    return dot > 0 && name.substring(0, dot).isNotBlank() &&
        name.substring(dot + 1).lowercase(Locale.ROOT) in extensions
}
