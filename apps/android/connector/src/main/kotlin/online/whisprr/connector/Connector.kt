package online.whisprr.connector

import java.io.File
import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.put
import kotlinx.serialization.json.Json
import org.matrix.rustcomponents.sdk.Client
import org.matrix.rustcomponents.sdk.ClientBuilder
import org.matrix.rustcomponents.sdk.ClientSessionDelegate
import org.matrix.rustcomponents.sdk.CrossProcessLockConfig
import org.matrix.rustcomponents.sdk.LogLevel
import org.matrix.rustcomponents.sdk.OAuthConfiguration
import org.matrix.rustcomponents.sdk.Session
import org.matrix.rustcomponents.sdk.SlidingSyncVersion
import org.matrix.rustcomponents.sdk.SlidingSyncVersionBuilder
import org.matrix.rustcomponents.sdk.SqliteStoreBuilder
import org.matrix.rustcomponents.sdk.TracingConfiguration
import org.matrix.rustcomponents.sdk.initPlatform
import uniffi.matrix_sdk.BackupDownloadStrategy
import uniffi.matrix_sdk_crypto.CollectStrategy
import uniffi.matrix_sdk_crypto.DecryptionSettings
import uniffi.matrix_sdk_crypto.TrustRequirement

/** Where the servers are. */
data class Servers(val service: String, val login: String, val messages: String, val clientId: String, val returnAddress: String)

/**
 * The app's only way to reach Matrix and the Whisprr service. [folder] must be the app's private storage.
 * Each person signed in on this phone needs their own folder.
 */
class Connector(private val servers: Servers, private val folder: File) {
    internal val service = Http(servers.service)
    private val vault = Vault(folder)

    init { startLibrary() }

    val signedIn: Boolean get() = File(folder, SESSION).exists()

    /** Sends a code by SMS. Returns the seconds to wait before another can be sent. */
    suspend fun requestCode(phone: String): Int =
        (service.ask("POST", "/v1/registration/code", body = buildJsonObject { put("phone", phone) })["resendAfter"] as JsonPrimitive).int

    /** Checks the code, and returns the page that finishes signing in. Open it in the phone's browser. */
    suspend fun checkCode(phone: String, code: String): SignIn {
        forget()
        val client = build()
        // The library makes a secret for this one attempt. The ticket is tied to it, so a stolen ticket is useless.
        val page = client.urlForOauth(
            OAuthConfiguration("Whisprr Online", servers.returnAddress, "https://whisprr.online/", null, null, null, mapOf(servers.messages to servers.clientId, servers.messages + "/" to servers.clientId)),
            null, null, null, null,
        )
        val address = page.loginUrl()
        val challenge = query(address)["code_challenge"] ?: error("the login address has no challenge")
        val ticket = service.ask("POST", "/v1/registration/verify", body = buildJsonObject { put("phone", phone); put("code", code); put("challenge", challenge) }).text("ticket")!!
        return SignIn("$address&login_hint=${URLEncoder.encode(ticket, "UTF-8")}", client)
    }

    inner class SignIn internal constructor(val page: String, private val client: Client) {
        /** [address] is where the browser returned to. */
        suspend fun finish(address: String): Account {
            require(address.startsWith(servers.returnAddress)) { "unexpected address" }
            client.loginWithOauthCallback(address)
            save(client.session())
            val account = account(client)
            // Signs out the previous phone and keeps its locked backup safe.
            account.ask("POST", "/v1/registration/complete")
            account.prepare()
            return account
        }
    }

    /** Opens the account that is signed in on this phone, also without a connection. */
    suspend fun open(): Account? {
        val saved = vault.read(SESSION)?.let { Json.parseToJsonElement(String(it)) as JsonObject } ?: return null
        // The way to sync was found when signing in. Asking again would keep the app closed while there is no connection.
        val version = SlidingSyncVersion.valueOf(saved.text("syncVersion")!!)
        val client = build(if (version == SlidingSyncVersion.NATIVE) SlidingSyncVersionBuilder.NATIVE else SlidingSyncVersionBuilder.NONE)
        client.restoreSession(Session(saved.text("accessToken")!!, saved.text("refreshToken"), saved.text("userId")!!, saved.text("deviceId")!!, saved.text("server")!!, saved.text("oauth"), version))
        return account(client)
    }

    /** Removes everything about the account from this phone. */
    fun forget() { folder.deleteRecursively() }

    private fun account(client: Client) = Account(client, service, Http(servers.messages), vault, folder, CoroutineScope(SupervisorJob()), ::forget)

    private suspend fun build(version: SlidingSyncVersionBuilder = SlidingSyncVersionBuilder.DISCOVER): Client {
        val key = vault.read(STORE_KEY) ?: randomBytes(32).also { vault.write(STORE_KEY, it) }
        val data = File(folder, "data").apply { mkdirs() }.path
        val cache = File(folder, "cache").apply { mkdirs() }.path
        return ClientBuilder()
            .homeserverUrl(servers.messages)
            .slidingSyncVersionBuilder(version)
            .crossProcessLockConfig(CrossProcessLockConfig.SingleProcess)
            .sqliteStore(SqliteStoreBuilder(data, cache).key(key))
            .setSessionDelegate(object : ClientSessionDelegate {
                override fun retrieveSessionFromKeychain(userId: String) = error("not used by a single process")
                override fun saveSessionInKeychain(session: Session) = save(session)
            })
            // Keys go only to devices their owner has signed, and messages from unsigned devices are not shown (ADR-16).
            .roomKeyRecipientStrategy(CollectStrategy.IDENTITY_BASED_STRATEGY)
            .decryptionSettings(DecryptionSettings(TrustRequirement.CROSS_SIGNED_OR_LEGACY))
            .enableShareHistoryOnInvite(false)
            .autoEnableCrossSigning(true)
            .autoEnableBackups(true)
            .backupDownloadStrategy(BackupDownloadStrategy.ONE_SHOT)
            .build()
    }

    private fun save(s: Session) = vault.write(SESSION, buildJsonObject {
        put("accessToken", s.accessToken); put("refreshToken", s.refreshToken); put("userId", s.userId); put("deviceId", s.deviceId); put("server", s.homeserverUrl); put("oauth", s.oauthData); put("syncVersion", s.slidingSyncVersion.name)
    }.toString().toByteArray())

    companion object {
        private const val SESSION = "session"
        private const val STORE_KEY = "store-key"
        private var started = false

        private fun startLibrary() = synchronized(this) {
            if (!started) initPlatform(TracingConfiguration(LogLevel.ERROR, emptyList(), emptyList(), false, null, null), false)
            started = true
        }

        private fun query(address: String) = URI(address).rawQuery.split('&').associate { it.substringBefore('=') to URLDecoder.decode(it.substringAfter('='), "UTF-8") }
    }
}
