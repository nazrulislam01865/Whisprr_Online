package online.whisprr.app.chats

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import online.whisprr.app.signup.RealPeople
import online.whisprr.connector.Account
import online.whisprr.connector.Chat
import online.whisprr.connector.ChatRow
import online.whisprr.connector.Message
import online.whisprr.connector.Person
import online.whisprr.connector.Sending
import online.whisprr.connector.Shows

/** One message as the screens need it. [real] is what the connector needs to act on it. */
data class Line(val key: String, val mine: Boolean, val at: Long, val shows: Shows, val text: String?, val sending: Sending, val real: Message? = null)

/** An open chat. */
interface Conversation {
    val id: String
    val lines: Flow<List<Line>>
    suspend fun send(text: String)
    suspend fun retry(line: Line)
    suspend fun remove(line: Line)
    /** Returns true at the beginning of the chat. */
    suspend fun older(): Boolean
    suspend fun markRead()
    fun close()
}

/** What the chat screens need from the servers. Tests use a stand-in. */
interface Messenger {
    val chats: StateFlow<List<ChatRow>?>
    val connected: StateFlow<Boolean>
    val signedOut: StateFlow<Boolean>
    suspend fun start()
    suspend fun stop()
    fun photo(chat: String): ByteArray?
    suspend fun find(username: String): Person?
    /** The chat or request that already exists with someone. */
    suspend fun with(person: String): String?
    suspend fun open(chat: String): Conversation
    /** Asks someone new to chat. */
    suspend fun begin(person: String): Conversation
    suspend fun accept(chat: String)
    suspend fun decline(chat: String)
}

class RealMessenger(private val account: Account) : Messenger {
    override val chats get() = account.chats.list
    override val connected get() = account.chats.connected
    override val signedOut get() = account.signedOut
    override suspend fun start() = account.start()
    override suspend fun stop() { account.stop() }
    override fun photo(chat: String) = account.chats.photo(chat)
    override suspend fun find(username: String) = account.chats.find(username)
    override suspend fun with(person: String) = account.chats.with(person)
    override suspend fun open(chat: String): Conversation = RealConversation(account.chat(chat))
    override suspend fun begin(person: String): Conversation = RealConversation(account.chatWith(person))
    override suspend fun accept(chat: String) = account.chats.accept(chat)
    override suspend fun decline(chat: String) = account.chats.decline(chat)
}

private class RealConversation(private val chat: Chat) : Conversation {
    override val id get() = chat.id
    override val lines: Flow<List<Line>> = chat.messages.map { all -> all.map { Line(it.key, it.mine, it.sentAt, it.shows, it.text, it.sending, it) } }
    override suspend fun send(text: String) = chat.send(text)
    override suspend fun retry(line: Line) { line.real?.let { chat.retry(it) } }
    override suspend fun remove(line: Line) { line.real?.let { chat.cancel(it) } }
    override suspend fun older() = chat.loadOlder()
    override suspend fun markRead() = chat.markRead()
    override fun close() = chat.close()
}
