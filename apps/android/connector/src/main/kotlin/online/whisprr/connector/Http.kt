package online.whisprr.connector

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * A refusal from a server. [code] is for the app to act on. Nothing private is kept here, so it is safe to log.
 * [retryAfter] is in seconds.
 */
class Refused(val status: Int, val code: String, message: String, val retryAfter: Int? = null, val triesLeft: Int? = null) : IOException(message)

internal class Http(private val base: String) {
    suspend fun ask(method: String, path: String, token: String? = null, body: JsonElement? = null): JsonObject =
        read(send(method, path, token, "application/json", (body ?: JsonObject(emptyMap()).takeIf { method != "GET" })?.toString()?.toByteArray()))

    /** For photos. An answer in JSON is returned as it came. */
    suspend fun askBytes(method: String, path: String, token: String?, jpeg: ByteArray?): ByteArray = send(method, path, token, "image/jpeg", jpeg)

    private suspend fun send(method: String, path: String, token: String?, type: String, body: ByteArray?): ByteArray = withContext(Dispatchers.IO) {
        val c = URL(base + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15_000
            c.readTimeout = 60_000
            c.instanceFollowRedirects = false
            token?.let { c.setRequestProperty("Authorization", "Bearer $it") }
            body?.let {
                c.doOutput = true
                c.setRequestProperty("Content-Type", type)
                c.outputStream.use { out -> out.write(it) }
            }
            val status = c.responseCode
            val answer = (if (status < 400) c.inputStream else c.errorStream)?.use { it.readBytes() } ?: ByteArray(0)
            if (status !in 200..299) {
                val json = read(answer)
                val e = json.obj("error")
                fun number(key: String) = (e?.get(key) as? JsonPrimitive)?.intOrNull
                throw Refused(status, e?.text("code") ?: json.text("errcode") ?: "http_$status", e?.text("message") ?: "The server refused the request ($status).", number("retryAfter"), number("triesLeft"))
            }
            answer
        } finally {
            c.disconnect()
        }
    }

    private fun read(answer: ByteArray) = runCatching { Json.parseToJsonElement(String(answer)) as JsonObject }.getOrDefault(JsonObject(emptyMap()))
}
