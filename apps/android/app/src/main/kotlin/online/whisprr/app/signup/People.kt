package online.whisprr.app.signup

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import online.whisprr.app.chats.Messenger
import online.whisprr.app.chats.RealMessenger
import online.whisprr.connector.Account
import online.whisprr.connector.Connector
import online.whisprr.connector.Profile

/** What sign-up and the profile need from the servers. Tests use a stand-in. */
interface People {
    /** Opens the account on this phone, also without a connection. False if nobody is signed in. */
    suspend fun open(): Boolean
    /** Returns the seconds to wait before asking again. */
    suspend fun requestCode(phone: String): Int
    /** Returns the page that finishes signing in. */
    suspend fun checkCode(phone: String, code: String): String
    suspend fun finish(address: String)
    fun savedProfile(): Profile?
    fun savedPhoto(): ByteArray?
    suspend fun loadProfile(): Profile
    suspend fun edit(name: String? = null, username: String? = null, bio: String? = null): Profile
    suspend fun isFree(username: String): Boolean
    /** Without a photo, removes the current one. */
    suspend fun setPhoto(jpeg: ByteArray?): Profile
    /** The chats of whoever is signed in. */
    val messenger: StateFlow<Messenger?>
}

class RealPeople(private val connector: Connector) : People {
    override val messenger = MutableStateFlow<Messenger?>(null)
    private var signIn: Connector.SignIn? = null
    private var account: Account? = null
        set(value) { field = value; messenger.value = value?.let(::RealMessenger) }

    override suspend fun open(): Boolean {
        if (account == null && connector.signedIn) account = connector.open()
        return account != null
    }
    override suspend fun requestCode(phone: String) = connector.requestCode(phone)
    override suspend fun checkCode(phone: String, code: String): String {
        account?.close(); account = null
        return connector.checkCode(phone, code).also { signIn = it }.page
    }
    override suspend fun finish(address: String) {
        account = checkNotNull(signIn).finish(address)
        signIn = null
    }
    private val profile get() = checkNotNull(account).profile
    override fun savedProfile() = profile.saved()
    override fun savedPhoto() = profile.savedPhoto()
    override suspend fun loadProfile() = profile.load()
    override suspend fun edit(name: String?, username: String?, bio: String?) = profile.edit(name, username, bio)
    override suspend fun isFree(username: String) = profile.isFree(username)
    override suspend fun setPhoto(jpeg: ByteArray?) = if (jpeg != null) profile.setPhoto(jpeg) else profile.removePhoto()
}
