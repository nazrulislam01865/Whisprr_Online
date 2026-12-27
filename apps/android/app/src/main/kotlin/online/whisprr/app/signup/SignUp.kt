package online.whisprr.app.signup

import android.os.SystemClock
import androidx.annotation.StringRes
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import online.whisprr.app.R
import online.whisprr.connector.Profile
import online.whisprr.connector.Refused

enum class Step { Opening, Welcome, Phone, Code, Name, Username, Home, Profile }
enum class Free { Unknown, Checking, Yes, No }

/** Something to tell the person. [value] fills the text: a number of tries or minutes, or a date. */
data class Problem(@param:StringRes val text: Int, val value: Any? = null)

data class SignUpState(
    val step: Step = Step.Opening,
    val phone: String = "",
    /** When another code can be asked for, on the clock that never jumps. */
    val resendAt: Long = 0,
    val busy: Boolean = false,
    val problem: Problem? = null,
    val profile: Profile = Profile(),
    val photo: ByteArray? = null,
    /** A photo chosen but not sent yet. */
    val newPhoto: ByteArray? = null,
    val username: String = "",
    val free: Free = Free.Unknown,
    val saved: Boolean = false,
    /** A page for the phone's browser. */
    val page: String? = null,
)

class SignUp(private val people: People, private val kept: SavedStateHandle) : ViewModel() {
    private val now = MutableStateFlow(SignUpState(phone = kept[PHONE] ?: ""))
    val state: StateFlow<SignUpState> = now
    private var checking: Job? = null
    private var waitingForBrowser = false

    init { open() }

    fun open() = work {
        if (!people.open()) return@work go(Step.Welcome)
        val saved = people.savedProfile()
        if (saved?.name != null && saved.username != null) show(saved) // works without a connection
        try {
            show(people.loadProfile())
        } catch (e: IOException) {
            if (e is Refused && e.status == 401) signedOut()
            else if (now.value.step == Step.Opening) throw e
        }
    }

    /** The server ended this session, for example because of a sign-in on another phone. */
    fun signedOut() { go(Step.Welcome); tell(R.string.problem_signed_out) }

    fun start() = go(Step.Phone)
    fun back() = when (now.value.step) {
        Step.Phone -> go(Step.Welcome)
        Step.Code -> { waitingForBrowser = false; go(Step.Phone) }
        Step.Username -> go(Step.Name)
        Step.Profile -> { now.update { it.copy(newPhoto = null) }; go(Step.Home) }
        else -> Unit
    }

    fun sendCode(typed: String) {
        val local = localNumber(typed)
        kept[PHONE] = local
        now.update { it.copy(phone = local) }
        if (!isMobileNumber(local)) return tell(R.string.problem_number)
        work {
            val wait = try { people.requestCode(PREFIX + local) } catch (e: Refused) {
                // A code is already on its way, for example after going back and forth.
                if (e.code == "resend_too_soon" && now.value.step == Step.Phone) e.retryAfter ?: 60 else throw e
            }
            now.update { it.copy(step = Step.Code, resendAt = SystemClock.elapsedRealtime() + wait * 1000L) }
        }
    }

    fun checkCode(typed: String) {
        val code = digits(typed)
        if (code.length != 6) return tell(R.string.problem_code_length)
        work { val page = people.checkCode(PREFIX + now.value.phone, code); waitingForBrowser = true; now.update { it.copy(page = page) } }
    }
    fun pageOpened() = now.update { it.copy(page = null) }

    /** The phone's browser came back. */
    fun returned(address: String) {
        if (!waitingForBrowser) { if (now.value.step in listOf(Step.Welcome, Step.Phone)) { go(Step.Phone); tell(R.string.problem_sign_in_stopped) }; return }
        waitingForBrowser = false
        work { people.finish(address); show(people.loadProfile()) }
    }
    /** The person closed the browser page. The code has been used, so they need another. */
    fun cameBackWithoutSigningIn() {
        if (!waitingForBrowser || now.value.busy) return
        waitingForBrowser = false
        go(Step.Phone); tell(R.string.problem_sign_in_stopped)
    }

    fun choosePhoto(jpeg: ByteArray?) { if (jpeg == null) tell(R.string.problem_photo) else now.update { it.copy(newPhoto = jpeg, problem = null, saved = false) } }

    fun saveName(name: String) {
        if (name.isBlank()) return tell(R.string.problem_name)
        work { sendPhoto(); val p = people.edit(name = name); now.update { it.copy(profile = p) }; go(if (p.username == null) Step.Username else Step.Home) }
    }

    /** Checks while the person types, without asking for every letter. */
    fun typeUsername(typed: String) {
        val name = username(typed)
        checking?.cancel()
        now.update { it.copy(username = name, problem = null, saved = false, free = if (isUsername(name)) Free.Checking else Free.Unknown) }
        if (!isUsername(name) || name == now.value.profile.username) { now.update { it.copy(free = Free.Unknown) }; return }
        checking = viewModelScope.launch {
            delay(400)
            val free = try { if (people.isFree(name)) Free.Yes else Free.No } catch (e: IOException) { Free.Unknown } // saving checks again
            now.update { if (it.username == name) it.copy(free = free) else it }
        }
    }
    fun saveUsername() {
        val name = now.value.username
        if (!isUsername(name)) return tell(R.string.problem_username)
        work { val p = people.edit(username = name); now.update { it.copy(profile = p) }; go(Step.Home) }
    }

    fun openProfile() { now.update { it.copy(username = it.profile.username.orEmpty(), free = Free.Unknown) }; go(Step.Profile) }
    fun saveProfile(name: String, bio: String) {
        val old = now.value.profile
        val username = now.value.username
        if (name.isBlank()) return tell(R.string.problem_name)
        if (!isUsername(username)) return tell(R.string.problem_username)
        work {
            sendPhoto()
            val p = people.edit(name.takeIf { it != old.name }, username.takeIf { it != old.username }, bio.takeIf { it != old.bio })
            now.update { it.copy(profile = p, free = Free.Unknown, saved = true) }
        }
    }
    fun removePhoto() {
        if (now.value.newPhoto != null) return now.update { it.copy(newPhoto = null) }
        work { val p = people.setPhoto(null); now.update { it.copy(profile = p, photo = null) } }
    }
    fun typing() { if (now.value.problem != null || now.value.saved) now.update { it.copy(problem = null, saved = false) } }

    private suspend fun sendPhoto() {
        val photo = now.value.newPhoto ?: return
        val p = people.setPhoto(photo)
        now.update { it.copy(profile = p, photo = photo, newPhoto = null) }
    }

    private fun show(p: Profile) = now.update {
        it.copy(profile = p, photo = people.savedPhoto(), problem = null, step = when {
            p.name == null -> Step.Name
            p.username == null -> Step.Username
            it.step == Step.Profile -> it.step
            else -> Step.Home
        })
    }
    private fun go(step: Step) = now.update { it.copy(step = step, problem = null, saved = false) }
    private fun tell(@StringRes text: Int, value: Any? = null) = now.update { it.copy(problem = Problem(text, value), saved = false) }

    private fun work(steps: suspend () -> Unit) {
        if (now.value.busy) return
        now.update { it.copy(busy = true, problem = null, saved = false) }
        viewModelScope.launch {
            try { steps() } catch (e: CancellationException) { throw e } catch (e: Exception) { explain(e) } finally { now.update { it.copy(busy = false) } }
        }
    }

    private fun explain(e: Exception) {
        val minutes = ((((e as? Refused)?.retryAfter ?: 60) + 59) / 60).coerceAtLeast(1)
        when ((e as? Refused)?.code) {
            "invalid_number" -> tell(R.string.problem_number)
            "wrong_code" -> if (e.triesLeft == 0) tell(R.string.problem_tries) else tell(R.string.problem_wrong_code, e.triesLeft)
            "code_expired" -> tell(R.string.problem_expired)
            "too_many_attempts" -> tell(R.string.problem_tries)
            "resend_too_soon", "too_many_codes", "too_many_requests" -> tell(R.string.problem_wait, minutes)
            "sms_unavailable" -> tell(R.string.problem_sms)
            "invalid_name" -> tell(R.string.problem_name)
            "invalid_bio" -> tell(R.string.problem_bio)
            "invalid_username" -> tell(R.string.problem_username)
            "username_taken" -> { tell(R.string.problem_username_taken); now.update { it.copy(free = Free.No) } }
            "username_too_soon" -> tell(R.string.problem_username_soon)
            "invalid_photo" -> tell(R.string.problem_photo)
            "not_signed_in", "phone_only" -> signedOut()
            null -> if (e is IOException) tell(R.string.problem_offline) else afterBrowser(e)
            else -> tell(R.string.problem_other)
        }
    }
    /** Finishing the sign-in failed inside the library. The code is used, so start again from the number. */
    private fun afterBrowser(e: Exception) {
        android.util.Log.w("Whisprr", "failed: ${e.javaClass.simpleName}") // never the message, which could hold private details
        if (now.value.step == Step.Code) { go(Step.Phone); tell(R.string.problem_sign_in_stopped) } else tell(R.string.problem_other)
    }

    companion object {
        const val PREFIX = "+880"
        private const val PHONE = "phone"
    }
}
