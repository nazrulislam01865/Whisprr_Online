package online.whisprr.app.chats

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import online.whisprr.app.R
import online.whisprr.app.signup.Problem
import online.whisprr.app.signup.isUsername
import online.whisprr.app.signup.username
import online.whisprr.connector.ChatRow
import online.whisprr.connector.Person
import online.whisprr.connector.Refused

enum class Place { List, New, Request, Talk }

data class ChatState(
    val place: Place = Place.List,
    /** Null until it has been read from the phone. */
    val rows: List<ChatRow>? = null,
    /** Without a connection for a few seconds. */
    val offline: Boolean = false,
    val busy: Boolean = false,
    val problem: Problem? = null,
    val search: String = "",
    val found: Person? = null,
    /** The open chat or request. Null when writing to someone for the first time. */
    val chat: String? = null,
    val person: Person? = null,
    /** Null until they have been read from the phone. */
    val lines: List<Line>? = null,
    val typed: String = "",
    val loadingOlder: Boolean = false,
    val beginning: Boolean = false,
) {
    val row: ChatRow? get() = rows?.firstOrNull { it.id == chat }
}

class ChatModel(private val messenger: Messenger, private val kept: SavedStateHandle) : ViewModel() {
    private val now = MutableStateFlow(ChatState())
    val state: StateFlow<ChatState> = now
    private var open: Conversation? = null
    private var reading: Job? = null
    private val sending = Mutex()
    private val inFront = MutableStateFlow(false)
    private val drafts = mutableMapOf<String, String>()

    init {
        viewModelScope.launch { messenger.chats.collect { rows -> now.update { s -> s.copy(rows = rows, person = rows?.firstOrNull { it.id == s.chat }?.person ?: s.person) } } }
        viewModelScope.launch { combine(messenger.connected, inFront) { on, front -> front && !on }.collectLatest { off -> if (off) delay(4_000); now.update { it.copy(offline = off) } } }
        kept.get<String>(CHAT)?.let { id -> viewModelScope.launch { val rows = messenger.chats.filterNotNull().first(); if (now.value.place == Place.List && rows.any { it.id == id }) openChat(id) } }
    }

    /** The app came to the front, or left it. */
    suspend fun front(on: Boolean) {
        inFront.value = on
        try { if (on) messenger.start() else messenger.stop() } catch (e: IOException) { Unit }
    }
    fun photo(row: ChatRow): ByteArray? = messenger.photo(row.id)

    fun back() {
        val s = now.value
        when (s.place) {
            Place.List -> return
            Place.New, Place.Request -> Unit
            Place.Talk -> { s.keyOfDraft()?.let { drafts[it] = s.typed }; leave() }
        }
        now.update { it.copy(place = Place.List, problem = null, chat = null, person = null, lines = null, busy = false) }
    }
    private fun ChatState.keyOfDraft() = chat ?: person?.id
    private fun leave() { reading?.cancel(); open?.close(); open = null; kept[CHAT] = null }

    fun openNew() = now.update { it.copy(place = Place.New, search = "", found = null, problem = null) }
    fun typeSearch(typed: String) = now.update { it.copy(search = username(typed), found = null, problem = null) }
    fun search() {
        val name = now.value.search
        if (!isUsername(name)) return tell(R.string.problem_username)
        work { val found = messenger.find(name); now.update { if (it.search != name) it else if (found == null) it.copy(problem = Problem(R.string.new_nobody, "@$name")) else it.copy(found = found) } }
    }
    fun writeTo(person: Person) = work {
        val chat = messenger.with(person.id)
        if (chat != null) openChat(chat) else now.update { it.copy(place = Place.Talk, chat = null, person = person, lines = emptyList(), beginning = true, typed = drafts[person.id].orEmpty(), problem = null) }
    }

    fun openChat(id: String) {
        val row = messenger.chats.value?.firstOrNull { it.id == id } // the newest, not what the screen shows
        if (row?.request == true) return now.update { it.copy(place = Place.Request, chat = id, person = row.person, problem = null) }
        now.update { it.copy(place = Place.Talk, chat = id, person = row?.person ?: it.found, lines = null, beginning = false, loadingOlder = false, typed = drafts[id].orEmpty(), problem = null) }
        reading?.cancel()
        reading = viewModelScope.launch { guarded { messenger.open(id).let { if (now.value.chat == id) read(it) else it.close() } } }
    }
    private fun read(conversation: Conversation) {
        open?.close()
        open = conversation
        kept[CHAT] = conversation.id
        reading = viewModelScope.launch {
            launch { conversation.lines.collect { lines -> now.update { it.copy(lines = lines) } } }
            // The other person sees "read" only while this chat is really on the screen.
            launch {
                var seen: String? = null
                combine(conversation.lines, inFront) { lines, front -> lines.lastOrNull { !it.mine }?.key.takeIf { front } }.collect { last -> if (last != null && last != seen) guarded(quiet = true) { conversation.markRead(); seen = last } }
            }
            olderFrom(conversation)
        }
    }

    fun older() { open?.let { viewModelScope.launch { olderFrom(it) } } }
    private suspend fun olderFrom(c: Conversation) {
        if (now.value.loadingOlder || now.value.beginning) return
        now.update { it.copy(loadingOlder = true) }
        guarded(quiet = true) { val end = c.older(); if (open === c) now.update { it.copy(beginning = end) } }
        now.update { it.copy(loadingOlder = false) }
    }

    fun type(text: String) = now.update { it.copy(typed = text, problem = null) }
    fun send() {
        val s = now.value
        val text = s.typed.trim()
        if (text.isEmpty() || s.busy) return
        if (text.length > MAX_TEXT) return tell(R.string.problem_message_long)
        val chat = open
        if (chat != null) {
            now.update { it.copy(typed = "", problem = null) }
            viewModelScope.launch { sending.withLock { guarded { chat.send(text) } } }
        } else if (s.chat == null && s.person != null) work {
            val new = messenger.begin(s.person.id)
            if (now.value.place != Place.Talk || now.value.person?.id != s.person.id) { new.send(text); new.close(); return@work }
            drafts.remove(s.person.id)
            now.update { it.copy(chat = new.id, typed = "") }
            read(new)
            new.send(text)
        }
    }
    fun retry(line: Line) { open?.let { viewModelScope.launch { guarded { it.retry(line) } } } }
    fun remove(line: Line) { open?.let { viewModelScope.launch { guarded { it.remove(line) } } } }

    fun accept() { val id = now.value.chat ?: return; work { messenger.accept(id); messenger.chats.filterNotNull().first { rows -> rows.none { it.id == id && it.request } }; openChat(id) } }
    fun decline() { val id = now.value.chat ?: return; work { messenger.decline(id); back() } }

    private fun tell(text: Int) = now.update { it.copy(problem = Problem(text)) }
    private fun work(steps: suspend () -> Unit) {
        if (now.value.busy) return
        now.update { it.copy(busy = true, problem = null) }
        viewModelScope.launch { guarded(steps = steps); now.update { it.copy(busy = false) } }
    }
    private suspend fun guarded(quiet: Boolean = false, steps: suspend () -> Unit) {
        try { steps() } catch (e: CancellationException) { throw e } catch (e: Exception) {
            if (e !is IOException) android.util.Log.w("Whisprr", "failed: ${e.javaClass.simpleName}") // never the message, which could hold private details
            if (!quiet) now.update {
                it.copy(problem = if (e is Refused && e.code == "too_many_requests") Problem(R.string.problem_wait, (((e.retryAfter ?: 60) + 59) / 60).coerceAtLeast(1))
                else Problem(if (e is Refused || messenger.connected.value) R.string.problem_other else R.string.problem_offline))
            }
        }
    }

    override fun onCleared() { open?.close() }

    companion object {
        /** BR-18 */
        const val MAX_TEXT = 4_000
        private const val CHAT = "chat"
    }
}
