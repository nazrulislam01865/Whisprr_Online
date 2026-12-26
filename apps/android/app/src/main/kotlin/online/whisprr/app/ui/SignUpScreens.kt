package online.whisprr.app.ui

import android.net.Uri
import android.os.SystemClock
import android.text.format.DateFormat
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.Instant
import java.util.Date
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.whisprr.app.R
import online.whisprr.app.signup.Free
import online.whisprr.app.signup.Problem
import online.whisprr.app.signup.SignUp
import online.whisprr.app.signup.SignUpState
import online.whisprr.app.signup.Step
import online.whisprr.app.signup.digits
import online.whisprr.app.signup.localNumber
import online.whisprr.app.signup.squarePhoto
import online.whisprr.app.ui.theme.DarkColours
import online.whisprr.app.ui.theme.Size
import online.whisprr.app.ui.theme.Space

/** Every screen up to the first chat. [extra] adds a way into the phone tests in development builds. */
@Composable
fun SignUpScreens(s: SignUpState, model: SignUp, extra: @Composable () -> Unit = {}) {
    var paper by rememberSaveable { mutableStateOf<Int?>(null) }
    paper?.let { title -> BackHandler { paper = null }; return Paper(title) { paper = null } }
    BackHandler(s.step in listOf(Step.Phone, Step.Code, Step.Username, Step.Profile)) { model.back() }
    when (s.step) {
        Step.Opening -> Opening(s, model)
        Step.Welcome -> Welcome(s, model::start, { paper = it }, extra)
        Step.Phone -> Phone(s, model)
        Step.Code -> Code(s, model)
        Step.Name -> Name(s, model)
        Step.Username -> Username(s, model)
        Step.Home -> Home(s, model::openProfile)
        Step.Profile -> ProfilePage(s, model) { paper = it }
    }
}

@Composable
private fun problem(p: Problem?): String? = when {
    p == null -> null
    p.value is Int && p.text == R.string.problem_wrong_code -> pluralStringResource(R.plurals.problem_wrong_code, p.value, p.value)
    p.value is Int && p.text == R.string.problem_wait -> pluralStringResource(R.plurals.problem_wait, p.value, p.value)
    else -> stringResource(p.text)
}

@Composable
private fun Opening(s: SignUpState, model: SignUp) = Box(Modifier.fillMaxSize().padding(Space.signUpMargin), Alignment.Center) {
    if (s.problem == null) CircularProgressIndicator()
    else Column(verticalArrangement = Arrangement.spacedBy(Space.large)) { Notice(problem(s.problem)!!, true); MainButton(stringResource(R.string.try_again), s.busy, onClick = model::open) }
}

@Composable
private fun Phone(s: SignUpState, model: SignUp) {
    var typed by rememberSaveable { mutableStateOf(s.phone) }
    val send = { model.sendCode(typed) }
    Page({ MainButton(stringResource(R.string.phone_continue), s.busy, onClick = send) }) {
        StepBar(1, model::back)
        Heading(stringResource(R.string.phone_label), stringResource(R.string.phone_title), stringResource(R.string.phone_about))
        Field(
            stringResource(R.string.phone_field), typed, { typed = localNumber(it); model.typing() }, Modifier.semantics { contentType = ContentType.PhoneNumber },
            stringResource(R.string.phone_hint), problem(s.problem), s.problem != null, keyboard = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done), onDone = send,
        ) {
            Text(stringResource(R.string.phone_country), style = MaterialTheme.typography.labelLarge)
            Box(Modifier.padding(horizontal = Space.medium).size(1.dp, 20.dp).background(DarkColours.cardBorder))
        }
    }
}

@Composable
private fun Code(s: SignUpState, model: SignUp) {
    var typed by rememberSaveable { mutableStateOf("") }
    var left by remember { mutableLongStateOf(0L) }
    LaunchedEffect(s.resendAt) {
        do { left = ((s.resendAt - SystemClock.elapsedRealtime() + 999) / 1000).coerceAtLeast(0); delay(500) } while (left > 0)
    }
    val check = { model.checkCode(typed) }
    Page({
        MainButton(stringResource(R.string.code_continue), s.busy, onClick = check)
        OtherButton(stringResource(R.string.code_change_number), !s.busy, model::back)
    }) {
        StepBar(2, model::back)
        Heading(stringResource(R.string.code_label), stringResource(R.string.code_title), stringResource(R.string.code_about, "${SignUp.PREFIX}\u00a0${s.phone.take(4)}\u00a0${s.phone.drop(4)}"))
        Field(
            stringResource(R.string.code_field), typed, { typed = digits(it).take(6); model.typing() }, Modifier.semantics { contentType = ContentType.SmsOtpCode }, "000000", problem(s.problem), s.problem != null,
            keyboard = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done), onDone = check,
            style = MaterialTheme.typography.titleLarge.copy(letterSpacing = 8.sp, textAlign = TextAlign.Center),
        )
        TextButton({ typed = ""; model.sendCode(s.phone) }, Modifier.align(Alignment.CenterHorizontally), left == 0L && !s.busy, colors = ButtonDefaults.textButtonColors(disabledContentColor = DarkColours.textSecondary)) {
            Text(if (left > 0) stringResource(R.string.code_resend_wait, "%d:%02d".format(left / 60, left % 60)) else stringResource(R.string.code_resend))
        }
    }
}

@Composable
private fun PhotoCard(s: SignUpState, name: String, model: SignUp) {
    val files = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val pick = rememberLauncherForActivityResult(PickVisualMedia()) { photo: Uri? -> if (photo != null) scope.launch { model.choosePhoto(squarePhoto(files, photo)) } }
    val shown = s.newPhoto ?: s.photo
    val shape = RoundedCornerShape(24.dp)
    Column(Modifier.fillMaxWidth().padding(top = Space.section - Space.small)) {
        Box(Modifier.fillMaxWidth().background(DarkColours.infoNote, shape).border(1.dp, DarkColours.cardBorder, shape).padding(Space.medium)) {
            Avatar(name, shown, 80.dp, Modifier.align(Alignment.Center).padding(vertical = 2.dp))
            RoundIcon(R.drawable.ic_camera, stringResource(R.string.photo_choose), { pick.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }, Modifier.align(Alignment.BottomEnd), DarkColours.background)
        }
        if (shown != null) TextButton(model::removePhoto, Modifier.align(Alignment.CenterHorizontally), !s.busy) { Text(stringResource(R.string.photo_remove)) }
    }
}

@Composable
private fun Name(s: SignUpState, model: SignUp) {
    var typed by rememberSaveable { mutableStateOf(s.profile.name.orEmpty()) }
    val save = { model.saveName(typed) }
    Page({
        MainButton(stringResource(R.string.phone_continue), s.busy, onClick = save)
        Small(stringResource(R.string.name_later))
    }) {
        StepBar(3, null)
        Heading(stringResource(R.string.name_label), stringResource(R.string.name_title), stringResource(R.string.name_about))
        PhotoCard(s, typed, model)
        NameField(typed, s, save) { typed = it; model.typing() }
    }
}

@Composable
private fun NameField(value: String, s: SignUpState, onDone: (() -> Unit)?, below: Boolean = true, onChange: (String) -> Unit) = Field(
    stringResource(R.string.name_field), value, onChange, Modifier.semantics { contentType = ContentType.PersonFullName }, stringResource(R.string.name_hint), if (below) problem(s.problem) else null, below && s.problem != null,
    keyboard = KeyboardOptions(KeyboardCapitalization.Words, imeAction = if (onDone != null) ImeAction.Done else ImeAction.Next), onDone = onDone,
)

@Composable
private fun UsernameField(s: SignUpState, model: SignUp, onDone: (() -> Unit)?, below: Boolean = true, rule: String = stringResource(R.string.username_rules)) {
    val p = if (below) problem(s.problem) else null
    Field(
        stringResource(R.string.username_field), s.username, model::typeUsername, Modifier.semantics { contentType = ContentType.NewUsername }, below = p ?: when (s.free) {
            Free.Unknown -> rule
            Free.Checking -> stringResource(R.string.username_checking)
            Free.Yes -> stringResource(R.string.username_free, "@" + s.username)
            Free.No -> stringResource(R.string.username_taken, "@" + s.username)
        },
        wrong = p != null || s.free == Free.No, good = s.free == Free.Yes,
        keyboard = KeyboardOptions(KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii, imeAction = if (onDone != null) ImeAction.Done else ImeAction.Next), onDone = onDone,
    ) { Text("@", Modifier.padding(end = 2.dp), color = DarkColours.textSecondary) }
}

@Composable
private fun Username(s: SignUpState, model: SignUp) = Page({
    MainButton(stringResource(R.string.username_done), s.busy, s.free != Free.No, model::saveUsername)
    Small(stringResource(R.string.username_later))
}) {
    StepBar(4, model::back)
    Heading(stringResource(R.string.username_label), stringResource(R.string.username_title), stringResource(R.string.username_about))
    UsernameField(s, model, model::saveUsername)
}

@Composable
private fun Home(s: SignUpState, onProfile: () -> Unit) = Page {
    Row(Modifier.fillMaxWidth().padding(top = Space.small), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Text(stringResource(R.string.chats), style = MaterialTheme.typography.displaySmall)
        val name = stringResource(R.string.open_profile)
        IconButton(onProfile, Modifier.size(Size.touch).semantics { contentDescription = name }) { Avatar(s.profile.name.orEmpty(), s.photo, 44.dp) }
    }
    Column(Modifier.fillMaxWidth().padding(top = 96.dp), Arrangement.spacedBy(Space.medium), Alignment.CenterHorizontally) {
        Mark(64.dp)
        Text(stringResource(R.string.chats_empty_title), style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
        Text(stringResource(R.string.chats_empty_about), color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
    }
}

@Composable
private fun ProfilePage(s: SignUpState, model: SignUp, onPaper: (Int) -> Unit) {
    var name by rememberSaveable { mutableStateOf(s.profile.name.orEmpty()) }
    var bio by rememberSaveable { mutableStateOf(s.profile.bio) }
    // The server says when; until then the field explains why a change would be refused.
    val from = s.profile.usernameChangeAfter?.let(Instant::parse)?.takeIf { it.isAfter(Instant.now()) }
    Page({
        if (s.problem != null) Notice(problem(s.problem)!!, true) else if (s.saved) Notice(stringResource(R.string.saved), false)
        MainButton(stringResource(R.string.save), s.busy) { model.saveProfile(name, bio) }
        Papers(onPaper)
    }) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(Space.large), Alignment.CenterVertically) {
            RoundIcon(R.drawable.ic_back, stringResource(R.string.back), model::back)
            Text(stringResource(R.string.profile), style = MaterialTheme.typography.titleLarge)
        }
        PhotoCard(s, name, model)
        NameField(name, s, null, false) { name = it; model.typing() }
        val rule = if (from != null) stringResource(R.string.username_from, DateFormat.getMediumDateFormat(LocalContext.current).format(Date.from(from))) else stringResource(R.string.username_later)
        if (from != null) Fixed(stringResource(R.string.username_field), "@" + s.profile.username, rule) else UsernameField(s, model, null, false, rule)
        Field(stringResource(R.string.bio_field), bio, { bio = it; model.typing() }, hint = stringResource(R.string.bio_hint), keyboard = KeyboardOptions(KeyboardCapitalization.Sentences), lines = 3)
    }
}

/** A value that cannot be changed now, and why. */
@Composable
private fun Fixed(label: String, value: String, why: String) = Column(Modifier.fillMaxWidth().padding(top = Space.section - Space.small).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(Space.small)) {
    Text(label, style = MaterialTheme.typography.labelLarge)
    Box(Modifier.fillMaxWidth().heightIn(min = Size.signUpField).background(DarkColours.infoNote, RoundedCornerShape(Size.corner)).padding(Space.large), Alignment.CenterStart) { Text(value, color = DarkColours.textSecondary) }
    Text(why, color = DarkColours.textSecondary, style = MaterialTheme.typography.bodySmall)
}

/** Available before sign-up and afterwards (FR-SET-04). */
@Composable
fun Papers(open: (Int) -> Unit) = FlowRow(horizontalArrangement = Arrangement.Center) {
    for (title in listOf(R.string.terms, R.string.privacy, R.string.help)) TextButton({ open(title) }) { Text(stringResource(title), color = DarkColours.textSecondary, style = MaterialTheme.typography.bodySmall) }
}

@Composable
private fun Paper(title: Int, onBack: () -> Unit) = Page {
    StepBar(null, onBack)
    Text(stringResource(title), Modifier.padding(top = Space.large), style = MaterialTheme.typography.displaySmall)
    Text(stringResource(if (title == R.string.help) R.string.help_text else R.string.not_written_yet), Modifier.padding(top = Space.large), color = DarkColours.textSecondary)
}

@Composable
private fun Small(text: String) = Text(text, Modifier.padding(vertical = Space.small), color = DarkColours.textSecondary, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
