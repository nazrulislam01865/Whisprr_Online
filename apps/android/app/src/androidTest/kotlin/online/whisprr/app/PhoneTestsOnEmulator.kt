package online.whisprr.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.concurrent.thread
import kotlinx.coroutines.runBlocking
import online.whisprr.app.phonetests.Person
import online.whisprr.app.phonetests.Tests
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Runs the phone tests that need no person, with a program tapping instead. Plain requests stand in for the browser,
 * so the real browser must still be tested on a phone. Choose one part with `-e part chatting`.
 */
@RunWith(AndroidJUnit4::class)
class PhoneTestsOnEmulator {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val app = context.applicationContext as WhisprrApp
    private var key: String? = null
    private val cookies = mutableMapOf<String, String>()
    private val person = object : Person {
        override fun openPage(address: String) { thread { browse(address) } }
        override suspend fun scan(): ByteArray = error("needs a camera")
        override suspend fun unlock() = true
        override suspend fun ask(question: String): Boolean = error("needs a person")
        override fun tell(text: String) = Unit
        override suspend fun saveKey(key: String): Boolean { this@PhoneTestsOnEmulator.key = key; return true }
        override suspend fun savedKey() = key
        override val many = 25 // an emulator without hardware help is many times slower than a phone
    }
    private val tests = Tests(context, person) {}

    /** Follows redirects and sends the pages' own forms, as a browser does. Cookies stay between sign-ins. */
    private fun browse(address: String) {
        var url = URL(address)
        var form: String? = null
        repeat(30) {
            val c = url.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            cookies.filterKeys { it.startsWith("${url.port} ") }.takeIf { it.isNotEmpty() }?.let { jar -> c.setRequestProperty("Cookie", jar.entries.joinToString("; ") { "${it.key.substringAfter(' ')}=${it.value}" }) }
            form?.let { body -> c.doOutput = true; c.setRequestProperty("Origin", "${url.protocol}://${url.authority}"); c.outputStream.use { it.write(body.toByteArray()) } }
            c.headerFields["Set-Cookie"]?.forEach { v -> v.substringBefore(';').let { cookies["${url.port} ${it.substringBefore('=')}"] = it.substringAfter('=') } }
            val to = c.getHeaderField("Location")
            if (to?.startsWith(WhisprrApp.RETURN_ADDRESS) == true) { app.returned.trySend(to); return }
            if (to != null) { url = URL(url, to); form = null; return@repeat }
            val page = (if (c.responseCode < 400) c.inputStream else c.errorStream).use { String(it.readBytes()) }
            val html = Regex("<form.*?</form>", RegexOption.DOT_MATCHES_ALL).find(page)?.value ?: return
            fun attribute(tag: String, name: String) = Regex("""\b$name="([^"]*)"""").find(tag)?.groupValues?.get(1)?.replace("&#x2f;", "/")?.replace("&amp;", "&")
            attribute(html.substringBefore('>'), "action")?.let { url = URL(url, it) }
            form = Regex("<input[^>]*>").findAll(html).mapNotNull { i -> attribute(i.value, "name")?.let { "${URLEncoder.encode(it, "UTF-8")}=${URLEncoder.encode(attribute(i.value, "value").orEmpty(), "UTF-8")}" } }.joinToString("&")
        }
    }

    private fun run(id: String) = runBlocking {
        val only = InstrumentationRegistry.getArguments().getString("part")
        assumeTrue(only == null && id != "stopping" || only == id)
        val part = Tests.parts.first { it.id == id }
        tests.run(part)
        assertEquals(tests.report(), true, tests.outcome(part))
    }

    @Test fun signingIn() = run("signing-in")
    @Test fun chatting() = run("chatting")
    @Test fun recovering() = run("recovering")

    /** Ends the app on purpose, so it runs alone. Afterwards run `-e part after-stopping`. */
    @Test fun stopping() = run("stopping")

    @Test fun afterStopping() = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("part") == "after-stopping")
        tests.resume()
        assertEquals(tests.report(), true, tests.outcome(Tests.parts.first { it.id == "stopping" }))
    }
}
