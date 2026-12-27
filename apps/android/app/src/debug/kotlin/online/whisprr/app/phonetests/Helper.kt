package online.whisprr.app.phonetests

import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** The program on the computer (tools/phone-tests), reached through the USB cable. */
class Helper {
    class Seen(val text: String?, val photo: Boolean)

    suspend fun code(phone: String): String = ask("code", "phone" to phone).getString("code")
    suspend fun friend(): String = ask("friend").getString("user")
    /** Someone with a name and username. Returns their ID and username. */
    suspend fun contact(name: String, accepting: Boolean): Pair<String, String> = ask("friend", "name" to name, "accepting" to accepting).let { it.getString("user") to it.getString("username") }
    suspend fun asks(friend: String, about: String, text: String): String = ask("ask", "user" to friend, "about" to about, "text" to text).getString("room")
    suspend fun join(friend: String, room: String) { ask("join", "user" to friend, "room" to room) }
    suspend fun tell(friend: String, room: String, what: String) { ask("tell", "user" to friend, "room" to room, "what" to what) }
    /** What this phone has told a contact: up to when messages arrived, and the last of theirs that was read. */
    suspend fun told(friend: String, room: String, about: String): Pair<Long, String?> = ask("told", "user" to friend, "room" to room, "about" to about).let { it.getLong("arrived") to if (it.isNull("read")) null else it.getString("read") }
    suspend fun joined(user: String, room: String) { ask("joined", "user" to user, "room" to room) }
    suspend fun send(friend: String, room: String, texts: List<String>) { ask("send", "user" to friend, "room" to room, "texts" to JSONArray(texts)) }
    suspend fun sendLater(friend: String, room: String, texts: List<String>, seconds: Int) { ask("sendLater", "user" to friend, "room" to room, "texts" to JSONArray(texts), "seconds" to seconds) }
    suspend fun seen(friend: String, room: String): List<Seen> = ask("seen", "user" to friend, "room" to room).getJSONArray("messages").let { all ->
        (0 until all.length()).map { i -> all.getJSONObject(i).let { Seen(if (it.isNull("text")) null else it.getString("text"), it.optBoolean("photo")) } }
    }
    suspend fun needsApproval(friend: String, about: String) = ask("status", "user" to friend, "about" to about).getBoolean("needsApproval")
    suspend fun accept(friend: String, about: String) { ask("accept", "user" to friend, "about" to about) }
    suspend fun network(on: Boolean) { ask("network", "on" to on) }
    /** Only when a program plays the person at the computer. */
    suspend fun browser(vararg values: Pair<String, Any>): JSONObject = ask("browser", *values)
    suspend fun report(text: String) { ask("report", "text" to text) }

    private suspend fun ask(action: String, vararg values: Pair<String, Any>): JSONObject = withContext(Dispatchers.IO) {
        val c = URL("http://localhost:9100/$action").openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.readTimeout = 180_000
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(JSONObject(values.toMap()).toString().toByteArray()) }
            val ok = c.responseCode == 200
            val text = (if (ok) c.inputStream else c.errorStream).use { String(it.readBytes()) }
            check(ok) { "helper $action: $text" }
            JSONObject(text)
        } finally {
            c.disconnect()
        }
    }
}
