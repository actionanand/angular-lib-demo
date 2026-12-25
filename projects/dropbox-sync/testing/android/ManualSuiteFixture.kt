package io.ngar.dropboxfixture

import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.UUID

/** Reads a synthetic prepared file for the browser interoperability assertion. */
@CapacitorPlugin(name = "ManualSuiteFixture")
class ManualSuiteFixture : Plugin() {
    @PluginMethod
    fun preparedBytes(call: PluginCall) {
        val id = runCatching { UUID.fromString(call.getString("id")).toString() }.getOrNull()
            ?: return call.reject("Missing synthetic file")
        val file = File(context.cacheDir, "ngar-manual-backups/$id/manual-fixture.ards")
        if (!file.isFile || file.length() > 8192) return call.reject("Invalid synthetic file")
        call.resolve(JSObject().put("bytes", Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)))
    }
}
