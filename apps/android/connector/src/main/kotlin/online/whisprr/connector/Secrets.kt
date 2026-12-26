package online.whisprr.connector

import com.google.crypto.tink.subtle.Hkdf
import com.google.crypto.tink.subtle.X25519
import java.math.BigInteger
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.IvParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// The small part of Matrix's published formats that the Kotlin library does not offer: reading and writing one stored
// secret, opening a kept copy of a key backup, and the key file used to hand keys to the library.

private val random = SecureRandom()
internal fun randomBytes(n: Int) = ByteArray(n).also(random::nextBytes)
internal fun ByteArray.base64(): String = Base64.getEncoder().withoutPadding().encodeToString(this)
internal fun String.fromBase64(): ByteArray = Base64.getDecoder().decode(trimEnd('='))
private fun hmac(key: ByteArray, data: ByteArray) = Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(key, "HmacSHA256")); doFinal(data) }
private fun aesCtr(key: ByteArray, iv: ByteArray, data: ByteArray) = Cipher.getInstance("AES/CTR/NoPadding").run { init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), IvParameterSpec(iv)); doFinal(data) }
// The top bit of the counter is kept clear, so that every program counts the same way.
private fun newIv() = randomBytes(16).also { it[8] = (it[8].toInt() and 0x7f).toByte() }

/** The key a person writes down. It opens the secrets stored on the server. */
internal class RecoveryKey private constructor(private val bytes: ByteArray) {
    /** True if this is the key described by the server's `m.secret_storage.key.*` entry. */
    fun fits(about: JsonObject): Boolean {
        val iv = about.text("iv") ?: return false
        val mac = about.text("mac") ?: return false
        return runCatching { MessageDigest.isEqual(lock("", ByteArray(32), iv.fromBase64()).second, mac.fromBase64()) }.getOrDefault(false)
    }

    fun open(name: String, locked: JsonObject): String? = runCatching {
        val data = locked.text("ciphertext")!!.fromBase64()
        val (aes, mac) = keys(name)
        if (!MessageDigest.isEqual(hmac(mac, data), locked.text("mac")!!.fromBase64())) return null
        String(aesCtr(aes, locked.text("iv")!!.fromBase64(), data))
    }.getOrNull()

    fun seal(name: String, secret: String): JsonObject {
        val iv = newIv()
        val (data, mac) = lock(name, secret.toByteArray(), iv)
        return JsonObject(mapOf("iv" to JsonPrimitive(iv.base64()), "ciphertext" to JsonPrimitive(data.base64()), "mac" to JsonPrimitive(mac.base64())))
    }

    private fun lock(name: String, data: ByteArray, iv: ByteArray): Pair<ByteArray, ByteArray> {
        val (aes, mac) = keys(name)
        return aesCtr(aes, iv, data).let { it to hmac(mac, it) }
    }

    private fun keys(name: String) = Hkdf.computeHkdf("HMACSHA256", bytes, ByteArray(32), name.toByteArray(), 64).let { it.copyOf(32) to it.copyOfRange(32, 64) }

    companion object {
        private const val LETTERS = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

        /** Reads a typed key. Spaces do not matter. Returns null if it has a typing mistake. */
        fun parse(typed: String): RecoveryKey? {
            var n = BigInteger.ZERO
            for (c in typed.filterNot(Char::isWhitespace)) {
                val digit = LETTERS.indexOf(c)
                if (digit < 0) return null
                n = n * BigInteger.valueOf(58) + BigInteger.valueOf(digit.toLong())
            }
            val all = n.toByteArray().dropWhile { it == 0.toByte() }.toByteArray()
            if (all.size != 35 || all[0] != 0x8B.toByte() || all[1] != 1.toByte() || all.fold(0) { a, b -> a xor b.toInt() } != 0) return null
            return RecoveryKey(all.copyOfRange(2, 34))
        }
    }
}

internal class BackupKey(private val secret: ByteArray) {
    val public: String get() = X25519.publicFromPrivate(secret).base64()

    /** Opens one message key from a backup. Returns null if it is damaged or belongs to another backup. */
    fun open(session: JsonObject): JsonObject? = runCatching {
        val shared = X25519.computeSharedSecret(secret, session.text("ephemeral")!!.fromBase64())
        val k = Hkdf.computeHkdf("HMACSHA256", shared, ByteArray(32), ByteArray(0), 80)
        // The format's check covers nothing, because of an old mistake that every Matrix program keeps for compatibility.
        val mac = session.text("mac")!!.fromBase64()
        if (!MessageDigest.isEqual(hmac(k.copyOfRange(32, 64), ByteArray(0)).copyOf(8), mac)) return null
        val plain = Cipher.getInstance("AES/CBC/PKCS5Padding").run {
            init(Cipher.DECRYPT_MODE, SecretKeySpec(k.copyOf(32), "AES"), IvParameterSpec(k.copyOfRange(64, 80)))
            doFinal(session.text("ciphertext")!!.fromBase64())
        }
        Json.parseToJsonElement(String(plain)) as JsonObject
    }.getOrNull()
}

/** The standard encrypted key file, which is the library's public way to give and take message keys. */
internal object KeyFile {
    private const val HEAD = "-----BEGIN MEGOLM SESSION DATA-----"
    private const val TAIL = "-----END MEGOLM SESSION DATA-----"

    fun write(keys: List<JsonObject>, password: String): String {
        val rounds = 1000 // the password is random and the file lives for a moment
        val salt = randomBytes(16)
        val iv = newIv()
        val (aes, mac) = derive(password, salt, rounds)
        val body = byteArrayOf(1) + salt + iv + byteArrayOf((rounds ushr 24).toByte(), (rounds ushr 16).toByte(), (rounds ushr 8).toByte(), rounds.toByte()) + aesCtr(aes, iv, JsonArray(keys).toString().toByteArray())
        val lines = Base64.getEncoder().encodeToString(body + hmac(mac, body)).chunked(76)
        return (listOf(HEAD) + lines + TAIL).joinToString("\n", postfix = "\n")
    }

    fun read(text: String, password: String): List<JsonObject> {
        val all = Base64.getDecoder().decode(text.substringAfter(HEAD).substringBefore(TAIL).filterNot(Char::isWhitespace))
        val body = all.copyOf(all.size - 32)
        val rounds = body.copyOfRange(33, 37).fold(0) { a, b -> (a shl 8) or (b.toInt() and 0xff) }
        val (aes, mac) = derive(password, body.copyOfRange(1, 17), rounds)
        require(body[0] == 1.toByte() && MessageDigest.isEqual(hmac(mac, body), all.copyOfRange(all.size - 32, all.size))) { "damaged key file" }
        return (Json.parseToJsonElement(String(aesCtr(aes, body.copyOfRange(17, 33), body.copyOfRange(37, body.size)))) as JsonArray).map { it as JsonObject }
    }

    private fun derive(password: String, salt: ByteArray, rounds: Int) =
        SecretKeyFactory.getInstance("PBKDF2withHmacSHA512").generateSecret(PBEKeySpec(password.toCharArray(), salt, rounds, 512)).encoded.let { it.copyOf(32) to it.copyOfRange(32, 64) }
}

internal fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content
internal fun JsonObject.obj(key: String) = this[key] as? JsonObject
