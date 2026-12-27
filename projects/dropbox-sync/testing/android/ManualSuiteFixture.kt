package io.ngar.dropboxfixture

import android.util.Base64
import android.os.Debug
import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.CancellationException

/** Reads a synthetic prepared file for the browser interoperability assertion. */
@CapacitorPlugin(name = "ManualSuiteFixture")
class ManualSuiteFixture : Plugin() {
    private val benchmarkScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @PluginMethod
    fun benchmark(call: PluginCall) {
        if (!context.applicationInfo.flags.let { it and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0 }) {
            return call.reject("Benchmark requires a debug fixture")
        }
        benchmarkScope.launch {
            try { call.resolve(JSObject().put("observations", manualFileBenchmark(context))) }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { call.reject("Synthetic file benchmark failed") }
        }
    }

    override fun handleOnDestroy() {
        benchmarkScope.cancel()
        super.handleOnDestroy()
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
        val file = File(context.cacheDir, "ngar-manual-backups/$id/manual-fixture.ards")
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
