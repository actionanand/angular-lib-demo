package io.ngar.dropboxfixture

import android.util.Base64
import android.os.Debug
import android.util.Log
import androidx.lifecycle.lifecycleScope
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Reads a synthetic prepared file for the browser interoperability assertion. */
@CapacitorPlugin(name = "ManualSuiteFixture")
class ManualSuiteFixture : Plugin() {
    @PluginMethod
    fun verifyBiometricExpiry(call: PluginCall) {
        val owner = activity ?: return call.reject("Missing fixture activity")
        val scope = call.getString("scope")?.takeIf { it == "manual" || it == "dropbox" }
            ?: return call.reject("Unknown synthetic scope")
        val host = context.applicationContext as FixtureApplication
        owner.lifecycleScope.launch {
            try {
                val elapsed = verifyMavenBiometricExpiry(owner, host, scope)
                call.resolve(JSObject().put("elapsedMs", elapsed))
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (failure: IllegalStateException) {
                call.reject(failure.message ?: "Maven biometric expiry check failed")
            }
        }
    }

    @PluginMethod
    fun setBiometricPreference(call: PluginCall) {
        val host = context.applicationContext as FixtureApplication
        host.fixtureBiometrics.updateEnabled(call.getBoolean("enabled") == true)
        call.resolve()
    }

    @PluginMethod
    fun fileMetrics(call: PluginCall) {
        val cache = context.cacheDir
        val runtime = Runtime.getRuntime()
        val bytes = cache.listFiles().orEmpty().filter { it.name == "ngar-manual-work" || it.name.startsWith("ar-manual-files-") }
            .sumOf { root -> root.walkTopDown().filter { it.isFile }.sumOf { it.length() } }
        call.resolve(JSObject().put("appPssKiB", Debug.getPss())
            .put("javaHeapBytes", runtime.totalMemory() - runtime.freeMemory()).put("privateBytes", bytes))
    }

    @PluginMethod
    fun stagedFileCount(call: PluginCall) {
        val count = File(context.cacheDir, "ngar-manual-work").listFiles().orEmpty().sumOf { directory ->
            directory.listFiles().orEmpty().count { it.isFile && it.name.startsWith("stage-") }
        }
        call.resolve(JSObject().put("count", count))
    }

    @PluginMethod
    fun replaceAuthorization(call: PluginCall) {
        val host = context.applicationContext as FixtureApplication
        host.manualCoordinator.revoke()
        host.manualAuthorization = null
        host.manualGeneration = null
        if (call.getBoolean("allow") == true) {
            host.manualAuthorization = host.manualCoordinator.authorize()
            host.manualGeneration = UUID.randomUUID().toString()
        }
        call.resolve()
    }
    @PluginMethod
    fun preparedBytes(call: PluginCall) {
        val id = runCatching { UUID.fromString(call.getString("id")).toString() }.getOrNull()
            ?: return call.reject("Missing synthetic file")
        val file = File(context.cacheDir, "ngar-manual-work").listFiles()
            ?.map { File(it, "$id/manual-fixture.ards") }?.singleOrNull { it.isFile }
            ?: return call.reject("Missing synthetic file")
        val maximum = if (call.getBoolean("memory") == true) 12 * 1024 * 1024 else 8192
        if (!file.isFile || file.length() > maximum) return call.reject("Invalid synthetic file")
        call.resolve(JSObject().put("bytes", Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)))
    }

    @PluginMethod
    fun memorySample(call: PluginCall) {
        val stage = call.getString("stage")
        if (stage !in setOf("snapshot", "prepared", "transferred", "previewed")) return call.reject("Unknown memory stage")
        Log.i("BackupManualMemory", "stage=$stage bytes=${call.getInt("bytes", 0)} app_pss_kib=${Debug.getPss()}")
        call.resolve()
    }
}
