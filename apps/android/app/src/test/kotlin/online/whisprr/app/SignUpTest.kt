package online.whisprr.app

import android.app.Application
import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.lifecycle.SavedStateHandle
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import online.whisprr.app.chats.ChatModel
import online.whisprr.app.chats.Messenger
import online.whisprr.app.signup.People
import online.whisprr.app.signup.SignUp
import online.whisprr.app.signup.Step
import online.whisprr.app.signup.localNumber
import online.whisprr.app.ui.ChatScreens
import online.whisprr.app.ui.SignUpScreens
import online.whisprr.app.ui.initials
import online.whisprr.app.ui.theme.WhisprrTheme
import online.whisprr.connector.Profile
import online.whisprr.connector.Refused
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Stands in for the servers. */
private class FakePeople(var signedIn: Boolean = false, var profile: Profile = Profile()) : People {
    var problem: IOException? = null
    val sent = mutableListOf<String>()
    var picture: ByteArray? = null
    private fun <T> answer(f: () -> T): T { problem?.let { problem = null; throw it }; return f() }
    override val messenger = MutableStateFlow<Messenger?>(null)
    override suspend fun open() = signedIn
    override suspend fun requestCode(phone: String) = answer { sent += phone; 60 }
    override suspend fun checkCode(phone: String, code: String) = answer { if (code != "123456") throw Refused(400, "wrong_code", "", null, 4); "http://localhost/login" }
    override suspend fun finish(address: String) = answer { signedIn = true }
    override fun savedProfile() = profile.takeIf { it.name != null }
    override fun savedPhoto() = picture
    override suspend fun loadProfile() = answer { profile }
    override suspend fun edit(name: String?, username: String?, bio: String?) = answer {
        if (username == "taken") throw Refused(409, "username_taken", "")
        profile = profile.copy(name = name ?: profile.name, username = username ?: profile.username, bio = bio ?: profile.bio); profile
    }
    override suspend fun isFree(username: String) = answer { username != "taken" }
    override suspend fun setPhoto(jpeg: ByteArray?) = answer { picture = jpeg; profile = profile.copy(photo = jpeg?.let { "p1" }); profile }
}

@RunWith(AndroidJUnit4::class)
@Config(application = Application::class)
class SignUpTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private lateinit var model: SignUp

    private fun show(people: People) {
        model = SignUp(people, SavedStateHandle())
        val chats = ChatModel(FakeMessenger(), SavedStateHandle())
        rule.setContent { WhisprrTheme { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { val s by model.state.collectAsState(); SignUpScreens(s, model) { val c by chats.state.collectAsState(); ChatScreens(c, s, chats, model::openProfile) } } } }
        rule.waitForIdle()
    }
    private fun tap(text: String) { rule.onNodeWithText(text).performScrollTo().performClick(); rule.waitForIdle() }
    private fun type(field: String, text: String) { rule.onNode(hasContentDescription(field) and hasSetTextAction()).performScrollTo().performTextReplacement(text); rule.waitForIdle() }
    private fun sees(text: String) = rule.onNodeWithText(text, substring = true).performScrollTo().assertIsDisplayed()

    private fun picture(name: String) = rule.picture(name)
    private fun photo(): ByteArray {
        val b = Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888).apply { eraseColor(0xFF5B8A72.toInt()) }
        Canvas(b).drawCircle(256f, 220f, 110f, android.graphics.Paint().apply { color = 0xFFF0D9B5.toInt() })
        return ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
    }

    @Test fun signsUpFromTheStart() {
        val people = FakePeople()
        show(people)
        picture("1-welcome"); tap("Get started")
        picture("2-number"); type("Mobile number", "01712 345678"); tap("Continue")
        assertEquals(listOf("+8801712345678"), people.sent)
        sees("+880\u00a01712\u00a0345678"); rule.onNodeWithText("New code in", substring = true).assertIsNotEnabled()
        type("Verification code", "১২৩৪৫৬"); picture("3-code"); tap("Verify and continue") // typed on a Bangla keyboard
        assertEquals("http://localhost/login", model.state.value.page)
        model.pageOpened(); model.returned("online.whisprr.app:/signed-in?code=x"); rule.waitForIdle()
        sees("Make it"); model.choosePhoto(photo()); type("Display name", "নাজমা আক্তার"); picture("4-name"); tap("Continue")
        type("Username", "Najma_1"); rule.mainClock.advanceTimeBy(500)
        rule.waitUntil(5000) { rule.onAllNodesWithText("@najma_1 is available.").fetchSemanticsNodes().isNotEmpty() }
        picture("5-username"); tap("Open Whisprr")
        rule.onNodeWithText("It’s quiet in here.").assertIsDisplayed(); picture("6-chats")
        assertEquals("নাজমা আক্তার", people.profile.name); assertEquals("najma_1", people.profile.username); assertEquals("p1", people.profile.photo)
    }

    @Test fun explainsProblems() {
        val people = FakePeople()
        show(people); tap("Get started")
        type("Mobile number", "0171234"); tap("Continue")
        sees("Please check the number."); assertTrue(people.sent.isEmpty()); picture("e1-number")
        type("Mobile number", "1712345678"); people.problem = IOException(); tap("Continue")
        sees("No connection."); picture("e2-offline")
        people.problem = Refused(429, "too_many_codes", "", 1500); tap("Continue"); sees("wait 25 minutes"); tap("Continue")
        type("Verification code", "12"); tap("Verify and continue"); sees("six digits")
        type("Verification code", "111111"); tap("Verify and continue"); sees("4 tries left"); picture("e3-wrong-code")
        people.problem = Refused(400, "code_expired", ""); tap("Verify and continue"); sees("expired"); picture("e4-expired")
        people.problem = Refused(429, "too_many_attempts", ""); tap("Verify and continue"); sees("Too many wrong codes")
        type("Verification code", "123456"); tap("Verify and continue"); model.pageOpened(); model.cameBackWithoutSigningIn(); rule.waitForIdle()
        sees("Signing in was stopped"); assertEquals(Step.Phone, model.state.value.step); picture("e5-stopped")
    }

    @Test fun continuesWhereItStopped() {
        show(FakePeople(true, Profile(name = "Sam")))
        assertEquals(Step.Username, model.state.value.step)
        type("Username", "taken"); rule.mainClock.advanceTimeBy(500)
        rule.waitUntil(5000) { rule.onAllNodesWithText("@taken is not available. Try another.").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("Open Whisprr").assertIsNotEnabled(); picture("e6-username-taken")
        type("Username", "ab"); tap("Open Whisprr"); assertEquals(R.string.problem_username, model.state.value.problem?.text)
    }

    @Test fun editsTheProfile() {
        val people = FakePeople(true, Profile("Samira Khan", "samira", "Tea first.\nThen talk.", null, Instant.now().plusSeconds(9 * 86_400).toString()))
        show(people)
        rule.onNodeWithContentDescription("Your profile").performClick(); rule.waitForIdle()
        picture("7-profile"); sees("You can change your username from")
        type("Display name", "Samira"); type("Bio", "Coffee."); tap("Save changes"); sees("Saved."); picture("8-profile-saved")
        assertEquals("Samira", people.profile.name); assertEquals("Coffee.", people.profile.bio)
        type("Display name", " "); tap("Save changes"); sees("Please enter a name")
        model.back(); rule.waitForIdle(); assertEquals(Step.Home, model.state.value.step)
    }

    @Test fun opensWithoutAConnectionButNotAfterBeingSignedOut() {
        val people = FakePeople(true, Profile("Sam", "sam")).apply { problem = IOException() }
        show(people); rule.onNodeWithText("It’s quiet in here.").assertIsDisplayed(); assertNull(model.state.value.problem)
        people.problem = Refused(401, "not_signed_in", ""); model.open(); rule.waitForIdle()
        sees("You’ve been signed out"); picture("e7-signed-out")
    }

    @Test fun firstOpeningWithoutAConnectionCanBeRepeated() {
        val people = FakePeople(true).apply { problem = IOException() }
        show(people); rule.onNodeWithText("No connection.", substring = true).assertIsDisplayed(); rule.onNodeWithText("Try again").performClick(); rule.waitForIdle(); assertEquals(Step.Name, model.state.value.step)
    }

    @Test @Config(qualifiers = "w320dp-h568dp-xhdpi")
    fun fitsASmallPhoneWithLargeText() {
        RuntimeEnvironment.setFontScale(2f)
        val people = FakePeople()
        show(people); picture("l1-welcome"); tap("Get started"); picture("l2-number")
        type("Mobile number", "1712345678"); tap("Continue"); picture("l3-code"); type("Verification code", "123456"); tap("Verify and continue")
        model.pageOpened(); model.returned("x"); rule.waitForIdle(); picture("l4-name")
        type("Display name", "Sam"); tap("Continue"); picture("l5-username"); type("Username", "sam_1"); tap("Open Whisprr"); picture("l6-chats")
        rule.onNodeWithContentDescription("Your profile").performClick(); picture("l7-profile")
    }

    @Test fun termsAndHelpAreAvailableBeforeSigningUp() {
        show(FakePeople())
        for (page in listOf("Terms", "Privacy", "Help")) { tap(page); sees(page); rule.onNodeWithContentDescription("Back").performClick(); rule.waitForIdle() }
        sees("Get started")
    }

    @Test fun readsNumbersAsPeopleTypeThem() {
        for (typed in listOf("1712345678", "01712345678", "+880 1712-345678", "8801712345678", "008801712345678", "০১৭১২৩৪৫৬৭৮")) assertEquals("1712345678", localNumber(typed))
        assertEquals("88", localNumber("88"))
        assertEquals("নাআ", initials("নাজমা আক্তার")); assertEquals("S", initials(" sam ")); assertEquals("", initials(" "))
    }
}
