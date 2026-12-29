package io.github.actionanand.ngar.manualbackup

import java.util.Locale

internal fun isAllowedRestoreFilename(name: String?, extensions: Set<String>): Boolean {
    if (name == null || name.length !in 1..180 || name.trim() != name ||
        name.any { it == '/' || it == '\\' || it.isISOControl() || it in '\u202a'..'\u202e' || it in '\u2066'..'\u2069' }) {
        return false
    }
    val dot = name.indexOf('.')
    return dot > 0 && name.substring(0, dot).isNotBlank() &&
        name.substring(dot + 1).lowercase(Locale.ROOT) in extensions
}
