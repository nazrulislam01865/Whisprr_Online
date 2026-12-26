package online.whisprr.connector

import java.io.File
import java.net.URLEncoder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import org.matrix.rustcomponents.sdk.BackupState
import org.matrix.rustcomponents.sdk.Client
import org.matrix.rustcomponents.sdk.ClientDelegate
import org.matrix.rustcomponents.sdk.CreateRoomParameters
import org.matrix.rustcomponents.sdk.Membership
import org.matrix.rustcomponents.sdk.RoomHistoryVisibility
import org.matrix.rustcomponents.sdk.RoomPreset
import org.matrix.rustcomponents.sdk.RoomVisibility
import org.matrix.rustcomponents.sdk.SyncService
import org.matrix.rustcomponents.sdk.VerificationState
import uniffi.matrix_sdk_common.BackgroundTaskFailureReason

/** Someone signed in on this phone. */
class Account internal constructor(
    internal val client: Client,
    private val service: Http,
    private val messages: Http,
    internal val vault: Vault,
    internal val folder: File,
    internal val scope: CoroutineScope,
    private val forget: () -> Unit,
) {
    val userId: String = client.userId()
    val deviceId: String = client.deviceId()
    val recovery = Recovery(this)
    val browsers = Browsers(this)
    val profile = OwnProfile(this)

    private val ended = MutableStateFlow(false)
    /** Becomes true when the server has ended this session, for example because of a sign-in on another phone. */
    val signedOut: StateFlow<Boolean> = ended
    private val watching = client.setDelegate(object : ClientDelegate {
        override fun didReceiveAuthError(isSoftLogout: Boolean) { ended.value = true }
        override fun onBackgroundTaskErrorReport(taskName: String, error: BackgroundTaskFailureReason) = Unit
    })
    private val syncLock = Mutex()
    private var sync: SyncService? = null

    /** True once this phone is signed by its owner. Until then, contacts' apps do not trust it. */
    val confirmed: Boolean get() = client.encryption().verificationState() == VerificationState.VERIFIED

    internal suspend fun prepare() {
        client.encryption().waitForE2eeInitializationTasks()
    }

    /** Starts receiving. Call when the app opens. */
    suspend fun start() = syncLock.withLock {
        val s = sync ?: client.syncService().withOfflineMode().finish().also { sync = it }
        s.start()
    }

    /** Stops receiving. Call when the app goes to the background. */
    suspend fun stop() = syncLock.withLock { sync?.stop() }

    suspend fun close() {
        stop()
        watching?.cancel()
        scope.cancel()
        client.close()
    }

    suspend fun signOut() {
        stop()
        client.logout()
        close()
        forget()
    }

    /** The chat with one other person. Makes it if there is none. */
    suspend fun chatWith(person: String): Chat {
        val id = client.getDmRoom(person)?.id() ?: client.createRoom(
            CreateRoomParameters(
                name = null, isEncrypted = true, isDirect = true, visibility = RoomVisibility.Private, preset = RoomPreset.TRUSTED_PRIVATE_CHAT, invite = listOf(person),
                // Fixed for the life of the chat: nobody can read messages from before they joined (ADR-16).
                historyVisibilityOverride = RoomHistoryVisibility.Joined,
            ),
        )
        return chat(id)
    }

    suspend fun chat(id: String): Chat {
        repeat(100) {
            client.getRoom(id)?.let { room ->
                if (room.membership() == Membership.INVITED) room.join()
                if (room.membership() == Membership.JOINED) {
                    sync?.roomListService()?.setRoomSubscriptions(listOf(id))
                    return Chat(this, room).also { it.start() }
                }
            }
            delay(100)
        }
        throw Refused(404, "no_chat", "This chat has not arrived on this phone yet.")
    }

    /** Chats this person was invited to but has not opened. */
    fun invitations(): List<String> = client.rooms().filter { it.membership() == Membership.INVITED }.map { it.id() }
    fun chats(): List<String> = client.rooms().filter { it.membership() == Membership.JOINED }.map { it.id() }

    /** Asks the Whisprr service, with a fresh access token if the last one ran out. */
    internal suspend fun ask(method: String, path: String, body: JsonElement? = null) = signed { service.ask(method, path, it, body) }
    internal suspend fun askBytes(method: String, path: String, jpeg: ByteArray? = null) = signed { service.askBytes(method, path, it, jpeg) }

    internal suspend fun askMessages(method: String, path: String, body: JsonElement? = null) = signed { messages.ask(method, "/_matrix/client/v3$path", it, body) }

    private suspend fun <T> signed(request: suspend (token: String) -> T): T = try {
        request(client.session().accessToken)
    } catch (e: Refused) {
        if (e.status != 401) throw e
        client.encryption().backupExistsOnServer() // any request through the library renews the token
        request(client.session().accessToken)
    }

    /** What the server stores for this account under [name]. The library offers only its own saved copy. */
    internal suspend fun stored(name: String): JsonObject = try {
        askMessages("GET", storedPath(name))
    } catch (e: Refused) {
        if (e.status == 404) JsonObject(emptyMap()) else throw e
    }
    internal suspend fun store(name: String, value: JsonObject) { askMessages("PUT", storedPath(name), value) }
    private fun storedPath(name: String) = "/user/${enc(userId)}/account_data/${enc(name)}"

    /** Waits until every message key on this phone is also in the locked backup on the server. */
    suspend fun waitForBackup() = client.encryption().waitForBackupUploadSteadyState(null)
    val backedUp: Boolean get() = client.encryption().backupState() == BackupState.ENABLED
}

internal fun enc(s: String): String = URLEncoder.encode(s, "UTF-8").replace("+", "%20")
