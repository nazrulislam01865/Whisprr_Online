package online.whisprr.connector

import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import org.matrix.rustcomponents.sdk.ClientException
import org.matrix.rustcomponents.sdk.LatestEventValue
import org.matrix.rustcomponents.sdk.Membership
import org.matrix.rustcomponents.sdk.MessageType
import org.matrix.rustcomponents.sdk.MsgLikeKind
import org.matrix.rustcomponents.sdk.Room
import org.matrix.rustcomponents.sdk.RoomListEntriesDynamicFilterKind
import org.matrix.rustcomponents.sdk.RoomListEntriesListener
import org.matrix.rustcomponents.sdk.RoomListEntriesUpdate
import org.matrix.rustcomponents.sdk.SendQueueRoomErrorListener
import org.matrix.rustcomponents.sdk.SyncService
import org.matrix.rustcomponents.sdk.SyncServiceState
import org.matrix.rustcomponents.sdk.SyncServiceStateObserver
import org.matrix.rustcomponents.sdk.TimelineItemContent
import org.matrix.rustcomponents.sdk.ToDeviceMessage
import org.matrix.rustcomponents.sdk.ToDeviceMessageListener
import uniffi.matrix_sdk_ui.LatestEventValueLocalState

/** What this account may see of someone else. [photo] changes with each new photo, and is missing until a request is accepted. */
data class Person(val id: String, val name: String?, val username: String?, val photo: String? = null)

enum class Shows { TEXT, PHOTO, OTHER, LOCKED, NOTHING }

/** One line of the chat list. [person] is missing until it has been read once. */
data class ChatRow(
    val id: String, val person: Person?, val shows: Shows, val text: String?, val mine: Boolean, val sending: Sending, val at: Long, val unread: Int,
    /** Someone new asks to chat. Their message cannot be read before accepting. */
    val request: Boolean,
    /** The other person is in the chat. */
    val accepted: Boolean,
)

/** The one-to-one chats of the person signed in on this phone. */
class Chats internal constructor(private val account: Account) {
    private val rows = MutableStateFlow<List<ChatRow>?>(null)
    /** Requests, then the latest first. Null until it has been read from the phone. */
    val list: StateFlow<List<ChatRow>?> = rows
    private val online = MutableStateFlow(false)
    val connected: StateFlow<Boolean> = online

    private val client get() = account.client
    private val scope get() = account.scope
    private val changed = Channel<Unit>(Channel.CONFLATED)
    // The library stops telling when these are released, so they are kept.
    private val kept = mutableListOf<AutoCloseable>()

    private val people = ConcurrentHashMap<String, Person>()
    /** Chats whose person was read since the app last came to the front, with whether they had accepted then. */
    private val fresh = ConcurrentHashMap<String, Boolean>()
    private var reading: Job? = null

    /** For each chat, the time of the latest message that reached the other person. */
    private val reached = MutableStateFlow<Map<String, Long>>(emptyMap())
    internal val delivered: StateFlow<Map<String, Long>> = reached
    /** For each chat, the time of the latest message this phone has told the other person about. */
    private val told = ConcurrentHashMap<String, Long>()
    private var telling: Job? = null

    /** Before the first message can arrive, so that nothing is missed. */
    internal suspend fun begin(sync: SyncService) {
        account.vault.read(PEOPLE)?.let { json(it) }?.forEach { (chat, p) -> people[chat] = person(p as JsonObject) }
        account.vault.read(TOLD)?.let { json(it) }?.let { told.putAll(times(it)) }
        reached.value = account.vault.read(REACHED)?.let { times(json(it)) }.orEmpty()
        kept += client.subscribeToCustomToDeviceMessages(listOf(DELIVERED), object : ToDeviceMessageListener { override fun onMessage(message: ToDeviceMessage) = hear(message) })
        kept += client.subscribeToSendQueueStatus(object : SendQueueRoomErrorListener {
            // The library stops sending in a chat after a failed connection. It must be told to go on.
            override fun onError(roomId: String, error: ClientException) { scope.launch { delay(3_000); if (online.value) quietly { client.enableAllSendQueues(true) } } }
        })
        kept += sync.state(object : SyncServiceStateObserver {
            override fun onUpdate(state: SyncServiceState) {
                online.value = state == SyncServiceState.RUNNING
                if (online.value) { scope.launch { quietly { client.enableAllSendQueues(true) } }; changed.trySend(Unit) }
            }
        })
        val all = sync.roomListService().allRooms().also { kept += it }
        val entries = all.entriesWithDynamicAdapters(2_000u, object : RoomListEntriesListener { override fun onUpdate(roomEntriesUpdate: List<RoomListEntriesUpdate>) { changed.trySend(Unit) } }).also { kept += it }
        entries.controller().also { kept += it }.setFilter(RoomListEntriesDynamicFilterKind.NonLeft)
        kept += entries.entriesStream()
        changed.trySend(Unit)
        scope.launch { for (x in changed) { quietly { refresh() }; delay(100) } }
    }
    /** Names and photos may have changed while the app was away. */
    internal fun cameToFront() { fresh.clear(); changed.trySend(Unit) }
    internal fun close() { kept.asReversed().forEach { runCatching { it.close() } }; kept.clear() }

    /** Someone with exactly this username, or null. */
    suspend fun find(username: String): Person? = try {
        account.ask("GET", "/v1/people/${enc(username)}").takeUnless { (it["me"] as? JsonPrimitive)?.booleanOrNull == true }?.let(::person)
    } catch (e: Refused) {
        if (e.code == "no_person" || e.code == "invalid_username") null else throw e
    }

    /** The chat or request that already exists with someone. */
    suspend fun with(person: String): String? = client.getDmRoom(person)?.takeIf { it.membership() == Membership.JOINED }?.id()
        ?: client.rooms().firstOrNull { it.membership() == Membership.INVITED && it.roomInfo().inviter?.userId == person }?.id()

    suspend fun accept(chat: String) { room(chat).join(); changed.trySend(Unit) }
    /** The other person is not told. */
    suspend fun decline(chat: String) { room(chat).leave(); changed.trySend(Unit) }
    private fun room(chat: String) = client.getRoom(chat) ?: throw Refused(404, "no_chat", "This chat is not on this phone.")

    fun photo(chat: String): ByteArray? = people[chat]?.photo?.let { account.vault.read(photoFile(chat)) }

    private suspend fun refresh() {
        val all = client.rooms().mapNotNull { row(it) }.sortedWith(compareByDescending<ChatRow> { it.request }.thenByDescending { it.at })
        rows.value = all
        if (!online.value) return
        if (all.any { fresh[it.id] != it.accepted } && reading?.isActive != true) reading = scope.launch { quietly { readPeople(all) } }
        if (all.any(::untold) && telling?.isActive != true) telling = scope.launch { delay(2_000); quietly { tell() } }
    }

    private suspend fun row(room: Room): ChatRow? {
        val info = room.roomInfo()
        val request = info.membership == Membership.INVITED
        if (!request && info.membership != Membership.JOINED) return null
        fun make(shows: Shows, text: String? = null, mine: Boolean = false, sending: Sending = Sending.SENT, at: Long = 0) =
            ChatRow(room.id(), people[room.id()], shows, text, mine, sending, at, if (request) 1 else info.numUnreadMessages.toInt(), request, !request && info.joinedMembersCount > 1u)
        return when (val latest = room.latestEvent()) {
            is LatestEventValue.Remote -> { val (shows, text) = describe(latest.content); make(shows, text, latest.isOwn, at = latest.timestamp.toLong()) }
            is LatestEventValue.Local -> {
                val (shows, text) = describe(latest.content)
                make(shows, text, true, when (latest.state) { LatestEventValueLocalState.IS_SENDING -> Sending.WAITING; LatestEventValueLocalState.HAS_BEEN_SENT -> Sending.SENT; LatestEventValueLocalState.CANNOT_BE_SENT -> Sending.FAILED }, latest.timestamp.toLong())
            }
            else -> make(Shows.NOTHING)
        }
    }

    private suspend fun readPeople(all: List<ChatRow>) {
        for (part in all.filter { fresh[it.id] != it.accepted }.chunked(20)) {
            val answer = account.ask("POST", "/v1/chats/people", buildJsonObject { put("chats", JsonArray(part.map { JsonPrimitive(it.id) })) })["people"] as JsonObject
            for (row in part) {
                val new = (answer[row.id] as? JsonObject)?.let(::person)
                if (new != null) {
                    if (new.photo != null && new.photo != people[row.id]?.photo) try { account.vault.write(photoFile(row.id), account.askBytes("GET", "/v1/chats/${enc(row.id)}/photo")) } catch (e: Refused) { if (e.status != 404) throw e }
                    people[row.id] = new
                }
                fresh[row.id] = row.accepted
            }
        }
        val here = all.mapTo(HashSet()) { it.id }
        people.keys.filter { it !in here }.forEach { people.remove(it); account.vault.delete(photoFile(it)) }
        account.vault.write(PEOPLE, buildJsonObject { people.forEach { (chat, p) -> put(chat, buildJsonObject { put("id", p.id); put("name", p.name); put("username", p.username); put("photo", p.photo) }) } }.toString().toByteArray())
        changed.trySend(Unit)
    }

    // Telling the sender that messages have reached this phone (FR-MSG-04). Matrix has no such signal, so this is our own:
    // encrypted, straight to the sender's devices, and one for all messages up to a time.
    private fun untold(r: ChatRow) = !r.request && !r.mine && r.shows != Shows.LOCKED && r.shows != Shows.NOTHING && r.at > (told[r.id] ?: 0) && r.person != null
    private suspend fun tell() {
        val waiting = rows.value.orEmpty().filter(::untold)
        for ((person, chats) in waiting.groupBy { it.person!!.id }) {
            val content = buildJsonObject { put("v", 1); put("upTo", buildJsonObject { chats.forEach { put(it.id, it.at) } }) }
            val missed = client.sendEncryptedToDeviceMessage(DELIVERED, mapOf(person to listOf("*")), content.toString()).failures
            if (missed.isNotEmpty()) android.util.Log.i("Whisprr", "delivered signal: ${missed.values.sumOf { it.size }} devices missed")
            chats.forEach { told[it.id] = it.at }
        }
        account.vault.write(TOLD, times(told))
        changed.trySend(Unit) // for messages that came in the meantime
    }
    private fun hear(m: ToDeviceMessage) {
        val from = m.encryptionInfo?.senderId ?: return // only a sender proven by encryption counts
        val chats = runCatching { client.getDmRooms(from).mapTo(HashSet()) { it.id() } }.getOrDefault(emptySet())
        val upTo = runCatching { times((json(m.content.toByteArray())["upTo"] as JsonObject)) }.getOrNull()?.filterKeys { it in chats } ?: return
        reached.update { old -> old + upTo.mapValues { (chat, at) -> maxOf(at, old[chat] ?: 0) } }
        synchronized(this) { account.vault.write(REACHED, times(reached.value)) }
    }

    /** Work in the background. A problem with the connection is tried again when something changes. */
    private suspend fun quietly(work: suspend () -> Unit) {
        try { work() } catch (e: CancellationException) { throw e } catch (e: IOException) { Unit } catch (e: Exception) { android.util.Log.w("Whisprr", "chats: ${e.javaClass.simpleName}") }
    }

    private companion object {
        const val DELIVERED = "online.whisprr.delivered.v1"
        const val PEOPLE = "people"
        const val TOLD = "told"
        const val REACHED = "reached"
        fun photoFile(chat: String) = "photo-" + enc(chat)
        fun json(b: ByteArray) = Json.parseToJsonElement(String(b)) as JsonObject
        fun person(p: JsonObject) = Person(p.text("id")!!, p.text("name"), p.text("username"), p.text("photo"))
        fun times(p: JsonObject): Map<String, Long> = p.mapNotNull { (chat, at) -> (at as? JsonPrimitive)?.longOrNull?.let { chat to it } }.toMap()
        fun times(p: Map<String, Long>) = buildJsonObject { p.forEach { (chat, at) -> put(chat, at) } }.toString().toByteArray()
    }
}

internal fun describe(content: TimelineItemContent): Pair<Shows, String?> = when (val kind = (content as? TimelineItemContent.MsgLike)?.content?.kind) {
    is MsgLikeKind.Message -> when (kind.content.msgType) {
        is MessageType.Text, is MessageType.Notice, is MessageType.Emote -> Shows.TEXT to kind.content.body
        is MessageType.Image -> Shows.PHOTO to null
        else -> Shows.OTHER to null
    }
    is MsgLikeKind.UnableToDecrypt -> Shows.LOCKED to null
    else -> Shows.NOTHING to null
}
