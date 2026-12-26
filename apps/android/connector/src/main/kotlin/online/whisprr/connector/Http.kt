package online.whisprr.connector

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** A refusal from a server. [code] is for the app to act on. Nothing private is kept here, so it is safe to log. */
class Refused(val status: Int, val code: String, message: String) : IOException(message)

internal class Http(private val base: String) {
    suspend fun ask(method: String, path: String, token: String? = null, body: JsonElement? = null): JsonObject = withContext(Dispatchers.IO) {
        val c = URL(base + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15_000
            c.readTimeout = 60_000
            c.instanceFollowRedirects = false
            token?.let { c.setRequestProperty("Authorization", "Bearer $it") }
            (body ?: JsonObject(emptyMap()).takeIf { method == "POST" })?.let {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { out -> out.write(it.toString().toByteArray()) }
            }
            val status = c.responseCode
            val text = (if (status < 400) c.inputStream else c.errorStream)?.use { String(it.readBytes()) }.orEmpty()
            val json = runCatching { Json.parseToJsonElement(text) as JsonObject }.getOrDefault(JsonObject(emptyMap()))
            if (status !in 200..299) {
                val e = json.obj("error")
                throw Refused(status, e?.text("code") ?: json.text("errcode") ?: "http_$status", e?.text("message") ?: "The server refused the request ($status).")
            }
            json
        } finally {
            c.disconnect()
        }
    }
}
