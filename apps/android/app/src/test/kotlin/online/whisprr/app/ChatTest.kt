package online.whisprr.app

import android.app.Application
import android.content.ClipboardManager
import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import java.io.IOException
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.runBlocking
import online.whisprr.app.chats.ChatModel
import online.whisprr.app.chats.Conversation
import online.whisprr.app.chats.Line
import online.whisprr.app.chats.Messenger
import online.whisprr.app.chats.Place
import online.whisprr.app.signup.SignUpState
import online.whisprr.app.ui.ChatScreens
import online.whisprr.app.ui.theme.WhisprrTheme
import online.whisprr.connector.ChatRow
import online.whisprr.connector.Person
import online.whisprr.connector.Profile
import online.whisprr.connector.Refused
import online.whisprr.connector.Sending
import online.whisprr.connector.Shows
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

/** Saved in build/pictures, to look at. */
fun AndroidComposeTestRule<*, out ComponentActivity>.picture(name: String) {
    waitForIdle()
    val view = activity.window.decorView
    val b = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
    runOnUiThread { view.draw(Canvas(b)) }
    File("build/pictures").apply { mkdirs() }.resolve("$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
}

/** Stands in for the servers. */
class FakeMessenger(vararg rows: ChatRow) : Messenger {
    override val chats = MutableStateFlow<List<ChatRow>?>(rows.toList())
    override val connected = MutableStateFlow(true)
    override val signedOut = MutableStateFlow(false)
    val talks = mutableMapOf<String, FakeTalk>()
    var known: Person? = null
    var problem: Exception? = null
    val declined = mutableListOf<String>()
    var begun = 0
    private fun check() { problem?.let { problem = null; throw it } }
    override suspend fun start() = Unit
    override suspend fun stop() = Unit
    override fun photo(chat: String): ByteArray? = null
    override suspend fun find(username: String): Person? { check(); return known?.takeIf { it.username == username } }
    override suspend fun with(person: String) = chats.value!!.firstOrNull { it.person?.id == person }?.id
    override suspend fun open(chat: String) = talks.getOrPut(chat) { FakeTalk(chat) }
    override suspend fun begin(person: String): Conversation { check(); begun++; chats.update { listOf(row("new", known, "", accepted = false)) + it!! }; return open("new") }
    override suspend fun accept(chat: String) { check(); chats.update { all -> all!!.map { if (it.id == chat) it.copy(request = false, accepted = true, unread = 0) else it } } }
    override suspend fun decline(chat: String) { check(); declined += chat; chats.update { all -> all!!.filter { it.id != chat } } }
}
class FakeTalk(override val id: String, vararg start: Line) : Conversation {
    override val lines = MutableStateFlow(start.toList())
    var read = 0; var retried = 0; var olderAsked = 0; var closed = false
    override suspend fun send(text: String) { lines.update { it + Line("k${it.size}", true, System.currentTimeMillis(), Shows.TEXT, text, Sending.WAITING) } }
    override suspend fun retry(line: Line) { retried++ }
    override suspend fun remove(line: Line) { lines.update { it - line } }
    override suspend fun older(): Boolean { olderAsked++; return true }
    override suspend fun markRead() { read++ }
    override fun close() { closed = true }
}

private fun at(daysAgo: Long, hour: Int, minute: Int = 0) = LocalDate.now().minusDays(daysAgo).atTime(LocalTime.of(hour, minute)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
private fun row(id: String, person: Person?, text: String?, mine: Boolean = false, sending: Sending = Sending.SENT, at: Long = at(1, 9), unread: Int = 0, request: Boolean = false, accepted: Boolean = !request, shows: Shows = Shows.TEXT) = ChatRow(id, person, shows, text, mine, sending, at, unread, request, accepted)
private val maya = Person("@maya:x", "Maya Sen", "mayar")
private val rows = arrayOf(
    row("ask", Person("@r:x", "Ria Chowdhury", "riah"), null, at = 0, unread = 1, request = true),
    row("maya", maya, "I left the playlist here ♫", at = at(0, 0, 2), unread = 2),
    row("najma", Person("@n:x", "নাজমা আক্তার", "najma_1"), "আপনি কেমন আছেন? আমি বাংলায় লিখছি।", mine = true, at = at(1, 18)),
    row("ishan", Person("@i:x", "Ishan Das", "ishan"), null, at = at(3, 12), unread = 120, shows = Shows.PHOTO),
    row("nabil", Person("@k:x", "Nabil Khan", "nabilc"), "Did that go through?", mine = true, sending = Sending.FAILED, at = at(40, 11)),
)
private val lines = arrayOf(
    Line("a", false, at(2, 16, 39), Shows.TEXT, "I left the playlist here ♫", Sending.SENT),
    Line("b", true, at(2, 16, 40), Shows.TEXT, "The rooftop needs a soundtrack.", Sending.READ),
    Line("c", false, at(1, 9), Shows.TEXT, "আপনি কেমন আছেন? আমি বাংলায় লিখছি। 👩‍👩‍👧‍👦", Sending.SENT),
    Line("d", true, at(1, 9, 1), Shows.TEXT, "ভালো আছি!", Sending.READ),
    Line("e", false, at(0, 0, 1), Shows.LOCKED, null, Sending.SENT),
    Line("f", true, at(0, 0, 1), Shows.TEXT, "Delivered to the phone, but not opened yet. This one is longer, so it needs a second line.", Sending.DELIVERED),
    Line("g", true, at(0, 0, 2), Shows.TEXT, "Only at the server", Sending.SENT),
    Line("h", true, at(0, 0, 3), Shows.TEXT, "This one failed", Sending.FAILED),
    Line("i", true, at(0, 0, 4), Shows.TEXT, "On its way", Sending.WAITING),
)

@RunWith(AndroidJUnit4::class)
@Config(application = Application::class)
class ChatTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private lateinit var model: ChatModel

    private fun show(m: Messenger, kept: SavedStateHandle = SavedStateHandle(), front: Boolean = true) {
        model = ChatModel(m, kept)
        runBlocking { model.front(front) }
        rule.setContent { WhisprrTheme { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { val s by model.state.collectAsState(); ChatScreens(s, SignUpState(profile = Profile("Sam", "sam")), model) {} } } }
        rule.waitForIdle()
    }
    private fun tap(text: String) { rule.onNodeWithText(text).performClick(); rule.waitForIdle() }
    private fun press(name: String) { rule.onNodeWithContentDescription(name).performClick(); rule.waitForIdle() }
    private fun type(field: String, text: String) { rule.onNode(hasContentDescription(field) and hasSetTextAction()).performTextReplacement(text); rule.waitForIdle() }
    private fun sees(text: String) = rule.onNodeWithText(text, substring = true).assertIsDisplayed()
    private fun count(name: String) = rule.onAllNodesWithContentDescription(name).fetchSemanticsNodes().size

    @Test fun listsChatsAndRequests() {
        val m = FakeMessenger(*rows); show(m)
        for (text in listOf("Maya Sen", "Yesterday", "99+", "Photo", "Wants to chat with you", "নাজমা আক্তার")) sees(text)
        assertEquals(1, count("120 unread messages")); assertEquals(1, count("Not sent"))
        picture("c1-chats")
        m.chats.value = null; rule.waitForIdle(); rule.onNodeWithContentDescription("Please wait").assertIsDisplayed()
        m.chats.value = emptyList(); rule.waitForIdle(); sees("Start a chat"); picture("c0-empty")
    }

    @Test fun showsAConversationAndItsStates() {
        val m = FakeMessenger(*rows); val talk = FakeTalk("maya", *lines); m.talks["maya"] = talk
        show(m); tap("Maya Sen")
        for (name in listOf("Read" to 2, "Delivered" to 1, "Sent" to 1, "Not sent" to 1, "Sending" to 1)) assertEquals(name.first, name.second, count(name.first))
        sees("Today"); sees("Yesterday"); sees("Waiting for this message"); picture("c2-conversation")
        assertEquals(1, talk.read)
        rule.onNodeWithText("This one failed").performClick(); rule.waitForIdle(); tap("Try again"); assertEquals(1, talk.retried)
        rule.onNodeWithText("This one failed").performClick(); rule.waitForIdle(); tap("Delete"); assertTrue(talk.lines.value.none { it.key == "h" })
        rule.onNodeWithText("Only at the server").performTouchInput { longClick() }; rule.waitForIdle(); picture("c3-copy"); tap("Copy")
        assertEquals("Only at the server", rule.activity.getSystemService(ClipboardManager::class.java).primaryClip!!.getItemAt(0).text.toString())
        rule.onNodeWithContentDescription("Send").assertIsNotEnabled()
        type("Message to Maya Sen", "  Tea?  "); press("Send"); assertEquals("Tea?", talk.lines.value.last().text); sees("Tea?")
        assertEquals("", model.state.value.typed)
        type("Message to Maya Sen", "x".repeat(4001)); press("Send"); sees("up to 4,000 characters")
        type("Message to Maya Sen", "kept for later"); press("Back"); assertTrue(talk.closed); tap("Maya Sen"); sees("kept for later")
    }

    @Test fun marksAsReadOnlyWhatIsOnTheScreen() {
        val m = FakeMessenger(*rows); val talk = FakeTalk("maya", *lines); m.talks["maya"] = talk
        show(m, front = false); tap("Maya Sen"); assertEquals(0, talk.read)
        runBlocking { model.front(true) }; rule.waitForIdle(); assertEquals(1, talk.read)
        runBlocking { model.front(false) }; talk.lines.update { it + Line("new", false, at(0, 0, 5), Shows.TEXT, "Hello?", Sending.SENT) }; rule.waitForIdle(); assertEquals(1, talk.read)
        runBlocking { model.front(true) }; rule.waitForIdle(); assertEquals(2, talk.read)
    }

    @Test fun findsSomeoneAndWritesTheFirstMessage() {
        val m = FakeMessenger().apply { known = maya }; show(m)
        tap("Start a chat"); type("Username to find", "ma"); tap("Find"); sees("Use 3 to 30 letters")
        type("Username to find", "nobody"); tap("Find"); sees("Nobody has the username @nobody."); picture("c5-nobody")
        type("Username to find", "@Mayar"); m.problem = Refused(429, "too_many_requests", "", 1500); tap("Find"); sees("wait 25 minutes")
        tap("Find"); sees("Maya Sen"); picture("c4-found"); tap("Maya Sen")
        sees("Maya Sen will be asked"); assertEquals("nothing is sent by only looking", 0, m.begun)
        type("Message to Maya Sen", "Hi!"); m.connected.value = false; m.problem = IOException(); press("Send"); sees("No connection."); assertEquals("Hi!", model.state.value.typed)
        m.connected.value = true; press("Send"); sees("hasn’t accepted yet"); sees("Hi!"); picture("c6-first-message"); assertEquals(1, m.begun)
        press("Back"); press("New chat"); type("Username to find", "mayar"); tap("Find"); tap("Maya Sen")
        assertEquals("the same chat opens", "new", model.state.value.chat)
    }

    @Test fun acceptsOrDeclinesARequest() {
        val m = FakeMessenger(*rows); m.talks["ask"] = FakeTalk("ask", Line("a", false, at(0, 0, 1), Shows.TEXT, "Hello, it’s Ria from class", Sending.SENT)); show(m)
        tap("Ria Chowdhury"); sees("@riah"); sees("You can read their message after you accept."); picture("c7-request")
        assertEquals(0, rule.onAllNodesWithText("Hello, it’s Ria", substring = true).fetchSemanticsNodes().size)
        m.problem = IOException(); tap("Accept"); assertEquals(Place.Request, model.state.value.place)
        tap("Accept"); sees("Hello, it’s Ria from class"); assertEquals(Place.Talk, model.state.value.place)
        press("Back"); m.chats.update { listOf(rows[0]) }; rule.waitForIdle(); tap("Ria Chowdhury"); tap("Decline"); assertEquals(listOf("ask"), m.declined); sees("It’s quiet in here.")
    }

    @Test fun saysWhenThereIsNoConnection() {
        val m = FakeMessenger(*rows); show(m); m.connected.value = false; rule.waitForIdle()
        assertEquals(0, rule.onAllNodesWithText("No connection.", substring = true).fetchSemanticsNodes().size) // a short break is not worth a word
        ShadowLooper.idleMainLooper(5, TimeUnit.SECONDS); rule.waitForIdle(); sees("No connection."); picture("c8-offline")
        m.connected.value = true; rule.waitForIdle(); assertFalse(model.state.value.offline)
    }

    @Test fun opensTheSameChatAfterTheAppWasClosed() {
        val m = FakeMessenger(*rows); val kept = SavedStateHandle(mapOf("chat" to "maya")); m.talks["maya"] = FakeTalk("maya", *lines); show(m, kept)
        sees("On its way"); press("Back"); assertFalse(kept.get<String>("chat") != null)
    }

    @Test @Config(qualifiers = "w320dp-h568dp-xhdpi")
    fun fitsASmallPhoneWithLargeText() {
        RuntimeEnvironment.setFontScale(2f)
        val m = FakeMessenger(*rows).apply { known = maya }; m.talks["maya"] = FakeTalk("maya", *lines); show(m); picture("m1-chats")
        tap("Maya Sen"); picture("m2-conversation"); press("Back"); tap("Ria Chowdhury"); picture("m3-request"); press("Back"); press("New chat"); type("Username to find", "nabilc"); picture("m4-new")
    }

    private fun picture(name: String) = rule.picture(name)
}
