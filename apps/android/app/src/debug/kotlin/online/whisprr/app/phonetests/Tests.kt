package online.whisprr.app.phonetests

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.os.Build
import android.os.Process
import android.os.SystemClock
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.random.Random
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull
import online.whisprr.app.WhisprrApp
import online.whisprr.connector.Account
import online.whisprr.connector.Chat
import online.whisprr.connector.Connector
import online.whisprr.connector.LinkFailed
import online.whisprr.connector.LinkSteps
import online.whisprr.connector.Message
import online.whisprr.connector.Refused
import online.whisprr.connector.Sending
import org.json.JSONObject

/** What needs a person, or a program playing one on the emulator. */
interface Person {
    fun openPage(address: String)
    suspend fun scan(): ByteArray
    suspend fun unlock(): Boolean
    suspend fun ask(question: String): Boolean
    /** Shows [text] while something happens elsewhere. */
    fun tell(text: String)
    suspend fun saveKey(key: String): Boolean
    suspend fun savedKey(): String?
    /** How many messages to send quickly. */
    val many: Int get() = 100
}

/**
 * The phone part of PT-01 to PT-04, run through the app's real connector. Results stay after the app is closed.
 * Each part starts with its own new account, except where a part continues after the app was stopped.
 */
class Tests(private val context: Context, private val person: Person, private val changed: () -> Unit) {
    class Part(val id: String, val title: String, val about: String, val run: suspend Tests.() -> Unit)

    private val app = context.applicationContext as WhisprrApp
    private val folder = File(context.noBackupFilesDir, "phone-tests").apply { mkdirs() }
    private val saved = File(folder, "results.json")
    private val results = if (saved.exists()) JSONObject(saved.readText()) else JSONObject()
    private val helper = Helper()
    private var part = ""

    // ---- Parts ----

    private suspend fun signingIn() {
        val a = connector("a")
        val phone = newPhone()
        val started = now()
        val first = signIn(a, phone)
        check("signs in and returns to the app with no taps in the browser", true, "${now() - started} ms in all, $lastHop ms in the browser")
        check("this phone is signed by its owner", eventually { first.confirmed })
        // Someone else starts signing in on this phone and stops. The browser remembers them.
        val other = connector("b")
        val otherPhone = newPhone()
        app.returned.tryReceive()
        helperCode(other, otherPhone).let { person.openPage(it.page) }
        check("an interrupted sign-in returns to the app", withTimeoutOrNull(60_000) { app.returned.receive() } != null)
        val third = signIn(connector("c"), newPhone())
        check("after an interrupted sign-in, the next person gets their own account", third.userId != first.userId)
        val otherAgain = connector("b")
        waitForNextCode()
        val again = signIn(otherAgain, phone)
        check("the same number opens the same account", again.userId == first.userId)
        first.start()
        check("the earlier phone is signed out", eventually(180) { first.signedOut.value })
        listOf(first, third, again).forEach { it.close() }
    }

    private suspend fun chatting() {
        val me = signIn(connector("main"), newPhone()).also { it.start() }
        val friend = helper.friend()
        val chat = me.chatWith(friend)
        helper.joined(friend, chat.id) // messages sent before that are not readable (CR-15)
        save("friend", friend); save("room", chat.id)
        chat.send("Hello from the phone")
        check("the contact can read a message", eventually { friendHas(friend, chat, "Hello from the phone") })
        val texts = listOf("আপনি কেমন আছেন? আমি বাংলায় লিখছি।", "Emoji 👩‍👩‍👧‍👦🇧🇩", "Line one\nline two", "<b>not bold</b> & \"quotes\"")
        helper.send(friend, chat.id, texts)
        check("Bangla, emoji and special characters arrive unchanged", eventually { texts.all { t -> chat.has(t) } })
        texts.forEach { chat.send(it) }
        check("and are sent unchanged", eventually { helper.seen(friend, chat.id).map { it.text }.let { s -> texts.all { it in s } } })

        val photo = photo()
        chat.sendPhoto(photo, "image/jpeg", 1200, 900)
        check("a photo is sent", eventually(60) { helper.seen(friend, chat.id).any { it.photo } })
        val mine = chat.find { it.hasPhoto && it.id != null }
        check("and opens again from the server, unchanged", me.photo(chat, mine).contentEquals(photo), "${photo.size / 1024} KB")

        val t = now()
        val many = (1..person.many).map { "fast $it" }
        many.forEach { chat.send(it) }
        check("${many.size} quick messages arrive once each and in order", eventually(120) { friendTexts(friend, chat).filter { it.startsWith("fast ") } == many }, "${now() - t} ms")
        val t2 = now()
        val burst = (1..person.many).map { "burst $it" }
        helper.send(friend, chat.id, burst)
        check("${burst.size} messages are received once each and in order", eventually(120) { chat.texts().filter { it.startsWith("burst ") } == burst }, "${now() - t2} ms")

        helper.network(false)
        try {
            chat.send("written while disconnected")
            delay(3000)
            check("a message written without a connection waits", chat.find { it.text == "written while disconnected" }.sending == Sending.WAITING)
        } finally {
            helper.network(true)
        }
        check("and is sent once when the connection returns", eventually(120) { friendTexts(friend, chat).count { it == "written while disconnected" } == 1 })
        note("space used by this account", "${size(File(folder, "main")) / 1024} KB")
        me.waitForBackup()
        chat.close(); me.close()
        val again = connector("main").open()!!
        val old = again.chat(chat.id)
        check("messages are still there after closing and opening", eventually { old.has("Hello from the phone") || old.loadOlder(250).let { false } })
        old.close(); again.close()
    }

    /** Finding someone, asking, accepting, message states and the chat list. */
    private suspend fun meeting() {
        val me = signIn(connector("meeting"), newPhone())
        me.profile.edit("Sam", "s" + System.currentTimeMillis())
        me.start()
        fun row(id: String) = me.chats.list.value?.firstOrNull { it.id == id }
        val (ria, name) = helper.contact("Ria", false)
        val found = me.chats.find(name)
        check("a person is found by the exact username", found?.id == ria && found.name == "Ria" && me.chats.find(name.dropLast(1)) == null)

        val chat = me.chatWith(ria)
        chat.send("The first message")
        val first = chat.find { it.text == "The first message" && it.id != null }
        check("the first message is sent before they accept", first.sending == Sending.SENT && eventually { row(chat.id)?.let { !it.accepted && it.text == "The first message" } == true })
        check("and cannot be read yet", helper.seen(ria, chat.id).isEmpty())
        helper.join(ria, chat.id)
        check("it can be read after they accept (CR-28)", eventually { friendHas(ria, chat, "The first message") })
        check("the list shows the name, and that they accepted", eventually { row(chat.id)?.let { it.accepted && it.person?.name == "Ria" } == true })

        suspend fun state(text: String) = chat.messages.value.lastOrNull { it.text == text }?.sending
        chat.send("Watch the ticks")
        check("a message is sent", eventually { state("Watch the ticks") == Sending.SENT })
        check("the contact receives it", eventually { friendHas(ria, chat, "Watch the ticks") })
        val told = now()
        helper.tell(ria, chat.id, "delivered")
        check("then delivered", eventually { state("Watch the ticks") == Sending.DELIVERED }, "${now() - told} ms")
        helper.tell(ria, chat.id, "read")
        check("then read", eventually { state("Watch the ticks") == Sending.READ })

        val replied = now()
        helper.send(ria, chat.id, listOf("A reply", "Another"))
        check("the list shows the reply, and how many are unread", eventually { row(chat.id)?.let { it.text == "Another" && it.unread == 2 && !it.mine } == true })
        val sent = chat.find { it.text == "Another" }.sentAt
        check("the contact is told that it was delivered", eventually { helper.told(ria, chat.id, me.userId).first >= sent }, "${now() - replied} ms")
        check("but not that it was read", helper.told(ria, chat.id, me.userId).second == null)
        chat.markRead()
        check("until it is", eventually { helper.told(ria, chat.id, me.userId).second == "Another" && row(chat.id)?.unread == 0 })

        chat.send("x".repeat(80_000)) // more than the server takes
        val big = { chat.messages.value.lastOrNull { it.mine && (it.text?.length ?: 0) == 80_000 } }
        check("a message that the server refuses is shown as failed", eventually { big()?.sending == Sending.FAILED })
        chat.retry(big()!!)
        delay(3000)
        check("trying again changes nothing here", eventually { big()?.sending == Sending.FAILED })
        chat.cancel(big()!!)
        chat.send("After the failure")
        check("it can be deleted, and later messages arrive", eventually { big() == null && friendHas(ria, chat, "After the failure") })
        chat.close()

        val (rahim, _) = helper.contact("Rahim", true)
        val asked = helper.asks(rahim, me.userId, "Hello, do you remember me?")
        check("a request shows who asks, and not what they wrote", eventually { row(asked)?.let { it.request && it.person?.name == "Rahim" && it.person?.photo == null && it.text == null } == true })
        check("writing to them opens their request", me.chats.with(rahim) == asked)
        me.chats.accept(asked)
        val theirs = me.chat(asked)
        check("their first message can be read after accepting", eventually { theirs.has("Hello, do you remember me?") || theirs.loadOlder().let { false } })
        theirs.send("Yes!")
        check("and answered", eventually { friendHas(rahim, theirs, "Yes!") })
        theirs.close()

        val (stranger, _) = helper.contact("Stranger", true)
        val unwanted = helper.asks(stranger, me.userId, "Buy this")
        eventually { row(unwanted)?.request == true }
        me.chats.decline(unwanted)
        check("a declined request goes away", eventually { row(unwanted) == null })
        me.close()

        val again = connector("meeting").open()!!
        again.start()
        check("after reopening, the list is still there", eventually { again.chats.list.value?.let { l -> l.size == 2 && l.any { it.person?.name == "Ria" && it.text == "After the failure" } } == true })
        val old = again.chat(chat.id)
        check("and still knows what was read", eventually { old.messages.value.lastOrNull { it.text == "Watch the ticks" }?.sending == Sending.READ || old.loadOlder().let { false } })
        old.close(); again.close()
    }

    /** Ends by stopping the app without warning. [afterStopping] continues when it is opened again. */
    private suspend fun stopping() {
        val me = open("main") ?: return skip("Run “Chatting” first")
        me.start()
        val chat = me.chat(load("room")!!)
        val run = Random.nextInt(100_000)
        save("stopped", "$run")
        repeat(20) { chat.send("stop $run $it") }
        Process.killProcess(Process.myPid())
    }

    private suspend fun afterStopping() {
        val run = load("stopped") ?: return
        save("stopped", null)
        val started = now()
        val me = open("main")!!
        val chat = me.chat(load("room")!!)
        check("the account opens after the app was stopped", true, "${now() - started} ms")
        me.start()
        val friend = load("friend")!!
        val all = (0 until 20).map { "stop $run $it" }
        val arrived = eventually(120) { friendTexts(friend, chat).filter { it.startsWith("stop $run ") }.size >= 20 }
        val got = friendTexts(friend, chat).filter { it.startsWith("stop $run ") }
        check("messages being sent when the app was stopped arrive once each and in order", arrived && got == all, "${got.size} of 20 arrived")
        helper.send(friend, chat.id, listOf("after $run"))
        check("the chat still works", eventually { chat.has("after $run") })
        chat.close(); me.close()
    }

    private suspend fun linking() {
        val me = open("main") ?: return skip("Run “Chatting” first")
        me.start()
        me.browsers.removeAll()
        person.tell("On the computer, open http://localhost:9999 and scan the code shown there.")
        check("the camera reads the code", true, "${link(me)}")
        check("one browser is listed", eventually { me.browsers.list().size == 1 })
        check("the browser shows the earlier messages", person.ask("Wait until the page on the computer says “Linked” and gives a number of messages.\n\nDoes it show earlier messages from the chat, with 0 unreadable?"))
        val chat = me.chat(load("room")!!)
        val word = "to the browser ${Random.nextInt(1000)}"
        chat.send(word)
        check("the browser receives new messages", person.ask("Does the page show “$word”?"))
        me.browsers.removeAll()
        check("the phone can remove the browser", me.browsers.list().isEmpty() && person.ask("Within about two minutes, the page should say that the phone removed this browser.\n\nDoes it say so?"))
        chat.close(); me.close()
    }

    private suspend fun recovering() {
        val phone = newPhone()
        var me = signIn(connector("r"), phone).also { it.start() }
        val friend = helper.friend()
        var chat = me.chatWith(friend)
        helper.joined(friend, chat.id) // messages sent before that are not readable (CR-15)
        val before = (1..10).map { "before $it" }
        chat.send("start")
        check("a contact is ready", eventually { friendHas(friend, chat, "start") })
        helper.send(friend, chat.id, before)
        eventually { before.all { chat.has(it) } }
        val t = now()
        val key = me.recovery.turnOn()
        check("recovery turns on", me.recovery.isOn(), "${now() - t} ms")
        val stored = person.saveKey(key)
        check("the key can be saved in the phone’s password manager", stored)
        me.waitForBackup()

        // The phone is lost: everything on it is gone, and the server is not told.
        val room = chat.id
        var codeSent = lastCodeAt
        chat.close(); me.close(); connector("r").forget()
        val away = (1..5).map { "while away $it" }
        helper.send(friend, room, away)
        waitForNextCode(codeSent)
        me = signIn(connector("r"), phone)
        val read = if (stored) person.savedKey() else key
        check("the key can be read back from the password manager", read == key || !stored)
        check("a wrong key is refused", refused("wrong_key") { me.recovery.recover(key.dropLast(1) + if (key.last() == 'a') 'b' else 'a') })
        val t2 = now()
        me.recovery.recover(read ?: key)
        val took = now() - t2
        me.start()
        check("the recovery key is accepted", eventually { me.confirmed }, "$took ms")
        chat = me.chat(room)
        check("old messages return", eventually(60) { chat.loadOlder(100); before.all { chat.has(it) } })
        check("messages sent while the phone was lost return", eventually(60) { away.all { chat.has(it) } })
        val both = listOf("both 1", "both 2")
        helper.send(friend, room, both)
        eventually { both.all { chat.has(it) } }
        me.recovery.recover(read ?: key) // as after an interruption
        chat.close(); chat = me.chat(room)
        check("recovering twice does no harm", eventually(60) { chat.loadOlder(100); (before + away + both).all { chat.has(it) } })
        check("the contact is not warned", !helper.needsApproval(friend, me.userId))

        val t3 = now()
        val newKey = me.recovery.replaceKey()
        check("the key can be replaced", newKey != key, "${now() - t3} ms")
        check("the old key no longer works", refused("wrong_key") { me.recovery.recover(key) })
        me.waitForBackup()

        // Lost again, and this time without the key.
        codeSent = lastCodeAt
        chat.close(); me.close(); connector("r").forget()
        waitForNextCode(codeSent)
        me = signIn(connector("r"), phone)
        me.recovery.startFresh()
        me.start()
        check("starting fresh works with only the SMS code", eventually { me.confirmed })
        chat = me.chat(room)
        check("the contact is told that the identity changed", eventually(60) { helper.needsApproval(friend, me.userId) })
        helper.accept(friend, me.userId)
        helper.send(friend, room, listOf("after fresh"))
        check("new messages work", eventually(60) { chat.has("after fresh") })
        check("old messages stay locked", chat.messages.value.none { it.text in before })
        val count = me.recovery.restoreKept(newKey)
        check("the old key opens the copy kept for 30 days", eventually(60) { chat.loadOlder(100); before.all { chat.has(it) } }, "$count message keys")
        chat.close(); me.close()
    }

    private suspend fun waiting() {
        val me = open("main") ?: return skip("Run “Chatting” first")
        me.start()
        val chat = me.chat(load("room")!!)
        val word = "after an hour ${Random.nextInt(1000)}"
        helper.sendLater(load("friend")!!, chat.id, listOf(word), 55 * 60)
        save("idle", word); save("idleSince", "${System.currentTimeMillis()}")
        chat.close(); me.close()
        person.tell("Lock the phone and leave it for an hour, still plugged in. Then open the app again, and tap this test once more.")
    }

    private suspend fun afterWaiting(word: String) {
        val minutes = (System.currentTimeMillis() - load("idleSince")!!.toLong()) / 60_000
        if (minutes < 56) { person.tell("Only $minutes minutes have passed. Please wait until an hour has passed, then tap this test again."); return }
        save("idle", null)
        val t = now()
        val me = open("main")!!
        me.start()
        val chat = me.chat(load("room")!!)
        check("a message sent during a long pause arrives when the app opens", eventually(60) { chat.has(word) }, "${now() - t} ms after $minutes minutes")
        chat.send("back after an hour")
        check("and the app can send again", eventually { friendHas(load("friend")!!, chat, "back after an hour") })
        chat.close(); me.close()
    }

    // ---- Running ----

    suspend fun run(p: Part) {
        part = p.id
        if (!(p.id == "waiting" && load("idle") != null)) results.put(p.id, JSONObject().put("checks", org.json.JSONArray()))
        attempt { p.run(this) }
    }

    /** Continues a part that ended by stopping the app. */
    suspend fun resume() {
        if (load("stopped") == null) return
        part = "stopping"
        attempt { afterStopping() }
    }

    private suspend fun attempt(f: suspend () -> Unit) {
        try { f() } catch (e: CancellationException) { throw e } catch (e: Exception) {
            check("no unexpected problem", false, listOfNotNull(e.javaClass.simpleName, (e as? Refused)?.code, (e as? LinkFailed)?.reason, e.message).distinct().joinToString(": ").take(300))
        }
        runCatching { helper.report(report()) }
        changed()
    }

    fun outcome(p: Part): Boolean? = checks(p.id).filter { it.has("ok") }.takeIf { it.isNotEmpty() }?.all { it.getBoolean("ok") }
    fun lines(p: Part): List<Pair<Boolean?, String>> = checks(p.id).map { c -> (if (c.has("ok")) c.getBoolean("ok") else null) to c.getString("text") + c.optString("detail").let { if (it.isEmpty()) "" else " ($it)" } }

    fun report() = buildString {
        appendLine("Whisprr Online phone tests")
        appendLine("Android ${Build.VERSION.RELEASE}, ${Build.MANUFACTURER} ${Build.MODEL}, ${Build.SUPPORTED_ABIS.first()}")
        for (p in parts) {
            appendLine("\n${p.title}: ${when (outcome(p)) { true -> "PASS"; false -> "FAIL"; null -> "not run" }}")
            for ((ok, text) in lines(p)) appendLine("  ${when (ok) { true -> "ok  "; false -> "FAIL"; null -> "note" }} $text")
        }
    }

    private fun checks(id: String): List<JSONObject> = results.optJSONObject(id)?.getJSONArray("checks")?.let { a -> (0 until a.length()).map(a::getJSONObject) }.orEmpty()
    private fun check(text: String, ok: Boolean, detail: String = "") = add(JSONObject().put("ok", ok).put("text", text).put("detail", detail))
    private fun note(text: String, detail: String) = add(JSONObject().put("text", text).put("detail", detail))
    private fun skip(why: String) { check(why, false) }
    private fun add(row: JSONObject) {
        results.getJSONObject(part).getJSONArray("checks").put(row)
        saved.writeText(results.toString())
        changed()
    }
    private fun save(name: String, value: String?) { results.put("~$name", value ?: JSONObject.NULL); saved.writeText(results.toString()) }
    private fun load(name: String): String? = if (results.isNull("~$name")) null else results.getString("~$name")

    // ---- Steps ----

    private var lastHop = 0L
    private var lastCodeAt = 0L
    private fun connector(name: String) = Connector(app.servers, File(folder, name))
    private suspend fun open(name: String): Account? = connector(name).takeIf { it.signedIn }?.open()
    private fun newPhone() = "+88017" + Random.nextInt(100_000_000).toString().padStart(8, '0')

    private suspend fun helperCode(c: Connector, phone: String): Connector.SignIn {
        c.requestCode(phone)
        lastCodeAt = now()
        return c.checkCode(phone, helper.code(phone))
    }

    private suspend fun signIn(c: Connector, phone: String): Account {
        val s = helperCode(c, phone)
        app.returned.tryReceive()
        val t = now()
        person.openPage(s.page)
        val back = withTimeoutOrNull(60_000) { app.returned.receive() } ?: error("the browser did not return to the app")
        lastHop = now() - t
        return s.finish(back)
    }

    /** The service sends one code a minute to each number. */
    private suspend fun waitForNextCode(since: Long = lastCodeAt) {
        val left = 61_000 - (now() - since)
        if (left > 0) { person.tell("Waiting ${left / 1000 + 1} seconds, because only one code a minute is allowed."); delay(left) }
        person.tell("")
    }

    private suspend fun link(me: Account): String {
        val code = person.scan()
        check("the screen lock is asked for first", person.unlock())
        val t = now()
        me.browsers.link(code, object : LinkSteps {
            override fun showNumber(number: String) = person.tell("Type this number on the computer:\n\n$number")
            override fun openPage(address: String) = person.openPage(address)
        })
        person.tell("")
        return "linked in ${now() - t} ms"
    }

    private suspend fun friendTexts(friend: String, chat: Chat) = helper.seen(friend, chat.id).mapNotNull { it.text }
    private suspend fun friendHas(friend: String, chat: Chat, text: String) = text in friendTexts(friend, chat)
    private suspend fun Chat.find(f: (Message) -> Boolean) = withTimeoutOrNull(30_000) { messages.first { it.any(f) }.last(f) } ?: error("not in the chat: ${messages.value.size} messages")
    private fun Chat.texts() = messages.value.mapNotNull { it.text }
    private fun Chat.has(text: String) = text in texts()
    private suspend fun Account.photo(chat: Chat, m: Message) = chat.photo(m)
    private suspend fun refused(code: String, f: suspend () -> Unit) = try { f(); false } catch (e: Refused) { e.code == code }
    private suspend fun eventually(seconds: Int = 30, f: suspend () -> Boolean): Boolean {
        val end = now() + seconds * 1000
        while (now() < end) { if (f()) return true; delay(250) }
        return false
    }
    private fun now() = SystemClock.elapsedRealtime()
    private fun size(f: File) = f.walk().filter(File::isFile).sumOf(File::length)
    private fun photo(): ByteArray {
        val b = Bitmap.createBitmap(1200, 900, Bitmap.Config.ARGB_8888)
        val c = Canvas(b)
        val p = Paint()
        repeat(400) { p.color = Color.rgb(Random.nextInt(256), Random.nextInt(256), Random.nextInt(256)); c.drawCircle(Random.nextFloat() * 1200, Random.nextFloat() * 900, 60f, p) }
        return ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray().also { check(BitmapFactory.decodeByteArray(it, 0, it.size) != null) }
    }

    companion object {
        val parts = listOf(
            Part("signing-in", "1. Signing in", "About 2 minutes. A browser page opens and closes by itself.") { signingIn() },
            Part("chatting", "2. Chatting", "About 2 minutes. Nothing to do.") { chatting() },
            Part("stopping", "3. Stopping the app", "The app closes by itself. Open it again, and the test finishes.") { stopping() },
            Part("linking", "4. Linking a browser", "Needs the camera and the computer’s screen.") { linking() },
            Part("recovering", "5. Recovery", "About 4 minutes. Save the key in your password manager when asked.") { recovering() },
            Part("waiting", "6. A long pause", "Leave the phone for an hour, then open the app and tap this again.") { load("idle")?.let { afterWaiting(it) } ?: waiting() },
            Part("meeting", "7. Meeting someone", "About 1 minute. Nothing to do.") { meeting() },
        )
    }
}
