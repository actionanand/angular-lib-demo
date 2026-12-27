package io.ngar.dropboxfixture

import android.app.Activity
import android.os.SystemClock
import com.actionanand.ar.dropboxsync.AuthorizedBackupPasswordResult
import com.actionanand.ar.dropboxsync.BiometricResetAuthentication
import com.actionanand.ar.dropboxsync.BiometricResetAuthorization
import com.actionanand.ar.dropboxsync.ManualBackupPasswordConfig
import com.actionanand.ar.dropboxsync.ManualBackupPasswordManager
import com.actionanand.ar.dropboxsync.ManualBackupResult
import com.actionanand.ar.dropboxsync.SyncError
import com.actionanand.ar.dropboxsync.SyncResult
import kotlinx.coroutines.delay

/** Holds the real grant past Maven's deadline without the bridge's expiry timer disposing of it first. */
internal suspend fun verifyMavenBiometricExpiry(activity: Activity, host: FixtureApplication, scope: String): Long {
    val replacement = "Synthetic expired biometric replacement".toCharArray()
    val original = "Fixture violet brook stones".toCharArray()
    try {
        return when (scope) {
            "manual" -> {
                val manager = ManualBackupPasswordManager(host, ManualBackupPasswordConfig("manual-fixture", 65536, 65536))
                val authorization = requireNotNull(host.manualBackupAuthorization("manual-fixture"))
                val authentication = manager.authenticateBiometricReset(activity, host.fixtureBiometrics, authorization,
                    "Verify manual expiry", "Cancel")
                afterGrantExpiry(authentication) { grant ->
                    check(manager.resetPasswordWithBiometrics(replacement, replacement, true, grant) ==
                        AuthorizedBackupPasswordResult.AuthorizationRevoked) { "Expired manual authorization was accepted" }
                    val payload = "Synthetic credential check".encodeToByteArray()
                    val stored = manager.encode(payload, authorization)
                    check(stored is ManualBackupResult.Success)
                    val decoded = manager.decode(stored.value, original)
                    check(decoded is ManualBackupResult.Success && decoded.value.contentEquals(payload)) {
                        "Manual credential changed after expired authorization"
                    }
                }
            }
            "dropbox" -> {
                val fixture = host.endToEnd
                val sync = fixture.sync
                val originalFiles = fixture.files()
                check(originalFiles.isNotEmpty() && !sync.passwordResetPending.value)
                val review = sync.reviewPasswordReset()
                check(review is SyncResult.Success)
                val authorization = requireNotNull(host.dropboxBackupAuthorization("persistent"))
                val authentication = sync.authenticateBiometricReset(activity, host.fixtureBiometrics, authorization,
                    review.value, "Verify Dropbox expiry", "Cancel")
                afterGrantExpiry(authentication) { grant ->
                    val result = sync.confirmPasswordResetWithBiometrics(review.value, replacement, replacement, true, grant)
                    check(result is SyncResult.Failure && result.error == SyncError.AUTHORIZATION_CANCELLED) {
                        "Expired Dropbox authorization did not return AUTHORIZATION_CANCELLED"
                    }
                    check(!sync.passwordResetPending.value && fixture.files() == originalFiles) {
                        "Expired Dropbox authorization touched the reset journal or remote backup listing"
                    }
                    check(sync.unlockBackupPassword(original) is SyncResult.Success) {
                        "Dropbox credential changed after expired authorization"
                    }
                }
            }
            else -> error("Unknown synthetic biometric expiry scope")
        }
    } finally {
        replacement.fill('\u0000')
        original.fill('\u0000')
    }
}

private suspend fun afterGrantExpiry(authentication: BiometricResetAuthentication,
    verify: suspend (BiometricResetAuthorization) -> Unit): Long {
    check(authentication is BiometricResetAuthentication.Verified) { "Maven did not issue a biometric grant" }
    return authentication.authorization.use { grant ->
        val issued = SystemClock.elapsedRealtime()
        delay(62_000)
        val elapsed = SystemClock.elapsedRealtime() - issued
        check(elapsed >= 60_000)
        verify(grant)
        elapsed
    }
}
