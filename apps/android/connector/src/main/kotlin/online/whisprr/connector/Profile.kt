package online.whisprr.connector

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** What someone shows about themselves. [name] and [username] are missing until they finish signing up. [photo] changes with each new photo. */
data class Profile(val name: String? = null, val username: String? = null, val bio: String = "", val photo: String? = null, val usernameChangeAfter: String? = null)

/** The profile of the person signed in on this phone. It lives in the Whisprr service, with a copy here for when there is no connection. */
class OwnProfile internal constructor(private val account: Account) {
    /** The copy on this phone. */
    fun saved(): Profile? = account.vault.read(PROFILE)?.let { read(Json.parseToJsonElement(String(it)) as JsonObject) }
    fun savedPhoto(): ByteArray? = account.vault.read(PHOTO)?.takeIf { it.isNotEmpty() }

    suspend fun load(): Profile {
        val old = saved()
        val new = keep(account.ask("GET", "/v1/profile"))
        if (new.photo == null) account.vault.write(PHOTO, ByteArray(0))
        else if (new.photo != old?.photo || savedPhoto() == null) account.vault.write(PHOTO, account.askBytes("GET", PHOTO_PATH))
        return new
    }

    /** Changes only what is given. */
    suspend fun edit(name: String? = null, username: String? = null, bio: String? = null): Profile = keep(
        account.ask("PATCH", "/v1/profile", buildJsonObject { name?.let { put("name", it) }; username?.let { put("username", it) }; bio?.let { put("bio", it) } }),
    )

    suspend fun isFree(username: String): Boolean = (account.ask("GET", "/v1/usernames/${enc(username)}")["available"] as? JsonPrimitive)?.booleanOrNull == true

    /** [jpeg] must be small and hold no hidden details, such as where it was taken. */
    suspend fun setPhoto(jpeg: ByteArray): Profile {
        account.askBytes("PUT", PHOTO_PATH, jpeg)
        return load()
    }
    suspend fun removePhoto(): Profile {
        account.ask("DELETE", PHOTO_PATH)
        return load()
    }

    private fun keep(answer: JsonObject): Profile {
        account.vault.write(PROFILE, answer.toString().toByteArray())
        return read(answer)
    }
    private fun read(p: JsonObject) = Profile(p.text("name"), p.text("username"), p.text("bio").orEmpty(), p.text("photo"), p.text("usernameChangeAfter"))

    private companion object {
        const val PROFILE = "profile"
        const val PHOTO = "photo"
        const val PHOTO_PATH = "/v1/profile/photo"
    }
}
