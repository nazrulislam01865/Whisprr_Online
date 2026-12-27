package online.whisprr.app.ui

import android.content.ClipData
import android.text.format.DateFormat
import androidx.activity.compose.BackHandler
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle as DayStyle
import java.util.Date
import kotlinx.coroutines.launch
import online.whisprr.app.R
import online.whisprr.app.chats.ChatModel
import online.whisprr.app.chats.ChatState
import online.whisprr.app.chats.Line
import online.whisprr.app.chats.Place
import online.whisprr.app.signup.SignUpState
import online.whisprr.app.ui.theme.DarkColours
import online.whisprr.app.ui.theme.Size
import online.whisprr.app.ui.theme.Space
import online.whisprr.connector.ChatRow
import online.whisprr.connector.Person
import online.whisprr.connector.Sending
import online.whisprr.connector.Shows

@Composable
fun ChatScreens(s: ChatState, me: SignUpState, model: ChatModel, onProfile: () -> Unit) {
    BackHandler(s.place != Place.List) { model.back() }
    when (s.place) {
        Place.List -> ChatList(s, me, model, onProfile)
        Place.New -> NewChat(s, model)
        Place.Request -> Request(s, model)
        Place.Talk -> Talk(s, model)
    }
}

@Composable
private fun nameOf(p: Person?): String = p?.name ?: p?.username?.let { "@$it" } ?: stringResource(R.string.person_unknown)

/** A screen whose middle part scrolls by itself. */
@Composable
private fun Frame(content: @Composable ColumnScope.() -> Unit) = Box(Modifier.fillMaxSize().safeDrawingPadding(), Alignment.TopCenter) { Column(Modifier.widthIn(max = 720.dp).fillMaxSize(), content = content) }

@Composable
private fun Offline(s: ChatState) { if (s.offline) Notice(stringResource(R.string.chats_offline), false, Modifier.padding(horizontal = Space.listMargin, vertical = Space.small)) }

@Composable
private fun ChatList(s: ChatState, me: SignUpState, model: ChatModel, onProfile: () -> Unit) = Frame {
    Row(Modifier.fillMaxWidth().padding(horizontal = Space.listMargin, vertical = Space.medium), Arrangement.spacedBy(Space.medium), Alignment.CenterVertically) {
        Text(stringResource(R.string.chats), Modifier.weight(1f).semantics { heading() }, maxLines = 1, style = headingStyle())
        val name = stringResource(R.string.open_profile)
        IconButton(onProfile, Modifier.size(Size.touch).semantics { contentDescription = name }) { Avatar(me.profile.name.orEmpty(), me.photo, 44.dp) }
        IconButton(model::openNew, Modifier.size(Size.touch), shape = RoundedCornerShape(Size.corner), colors = IconButtonDefaults.iconButtonColors(DarkColours.accent, DarkColours.onAccent)) { Icon(painterResource(R.drawable.ic_new), stringResource(R.string.new_chat), Modifier.size(22.dp)) }
    }
    Offline(s)
    when {
        s.rows == null -> Box(Modifier.fillMaxSize(), Alignment.Center) { val waiting = stringResource(R.string.working); CircularProgressIndicator(Modifier.semantics { contentDescription = waiting }) }
        s.rows.isEmpty() -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(Space.signUpMargin)) {
            item {
                Column(Modifier.fillMaxWidth().padding(top = Space.section), Arrangement.spacedBy(Space.medium), Alignment.CenterHorizontally) {
                    Mark(64.dp)
                    Text(stringResource(R.string.chats_empty_title), style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
                    Text(stringResource(R.string.chats_empty_about), color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                    Gap(Space.small)
                    MainButton(stringResource(R.string.chats_empty_start), onClick = model::openNew)
                }
            }
        }
        else -> LazyColumn(Modifier.fillMaxSize()) {
            val (asked, chats) = s.rows.partition { it.request }
            if (asked.isNotEmpty()) item("asked") { Label(R.string.requests) }
            items(asked, { it.id }) { ChatLine(it, model) }
            if (asked.isNotEmpty() && chats.isNotEmpty()) item("recent") { Label(R.string.recent_chats) }
            items(chats, { it.id }) { ChatLine(it, model) }
        }
    }
}

@Composable
private fun headingStyle() = MaterialTheme.typography.displaySmall.let { style -> val size = with(LocalDensity.current) { minOf(style.fontSize.toDp(), 44.dp).toSp() }; style.copy(fontSize = size, lineHeight = size * 1.1) }

@Composable
private fun Label(@StringRes text: Int) = Text(stringResource(text).uppercase(), Modifier.padding(horizontal = Space.listMargin, vertical = Space.medium).semantics { heading() }, color = DarkColours.accent, style = MaterialTheme.typography.labelSmall)

@Composable
private fun ChatLine(r: ChatRow, model: ChatModel) = Column(Modifier.clickable { model.openChat(r.id) }.padding(horizontal = Space.listMargin)) {
    val name = nameOf(r.person)
    Row(Modifier.fillMaxWidth().heightIn(min = 65.dp).padding(vertical = Space.medium), Arrangement.spacedBy(Space.medium), Alignment.CenterVertically) {
        Avatar(name, remember(r.person?.photo) { model.photo(r) }, 44.dp, description = null)
        Column(Modifier.weight(1f)) {
            Text(name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (r.mine && r.sending in listOf(Sending.WAITING, Sending.FAILED)) State(r.sending)
                Text(
                    if (r.request) stringResource(R.string.request_line) else shown(r.shows, r.text) ?: "", maxLines = 1, overflow = TextOverflow.Ellipsis,
                    color = if (r.unread > 0) DarkColours.text else DarkColours.textSecondary, style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (r.at > 0) Text(whenShort(r.at), color = DarkColours.textSecondary, style = MaterialTheme.typography.labelSmall)
            if (r.unread > 0 && !r.request) {
                val spoken = pluralStringResource(R.plurals.unread, r.unread, r.unread)
                Text(if (r.unread > 99) "99+" else "%d".format(r.unread), Modifier.semantics { contentDescription = spoken }.background(DarkColours.accent, CircleShape).padding(horizontal = 7.dp, vertical = 1.dp), DarkColours.onAccent, style = MaterialTheme.typography.labelSmall)
            }
        }
    }
    HorizontalDivider(color = DarkColours.divider)
}

/** What a message says, or a few words in place of what cannot be shown. */
@Composable
private fun shown(shows: Shows, text: String?): String? = when (shows) {
    Shows.TEXT -> text
    Shows.PHOTO -> stringResource(R.string.shows_photo)
    Shows.OTHER -> stringResource(R.string.shows_other)
    Shows.LOCKED -> stringResource(R.string.shows_locked)
    Shows.NOTHING -> null
}

@Composable
private fun TopBar(onBack: () -> Unit, content: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = Space.medium, vertical = Space.small), Arrangement.spacedBy(Space.medium), Alignment.CenterVertically) {
        RoundIcon(R.drawable.ic_back, stringResource(R.string.back), onBack, colour = Color.Transparent)
        content()
    }
    HorizontalDivider(color = DarkColours.divider)
}

@Composable
private fun NewChat(s: ChatState, model: ChatModel) = Frame {
    TopBar(model::back) { Text(stringResource(R.string.new_chat), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge) }
    LazyColumn(Modifier.fillMaxWidth().weight(1f), contentPadding = PaddingValues(Space.listMargin)) {
        item {
            Text(stringResource(R.string.new_about), color = DarkColours.textSecondary)
            Field(
                stringResource(R.string.new_field), s.search, model::typeSearch, below = problem(s.problem), wrong = s.problem != null,
                keyboard = KeyboardOptions(KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii, imeAction = ImeAction.Search), onDone = model::search,
            ) { Text("@", Modifier.padding(end = 2.dp), color = DarkColours.textSecondary) }
            Gap(Space.large)
            val found = s.found
            if (found == null) MainButton(stringResource(R.string.new_find), s.busy, onClick = model::search)
            else Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(Size.corner)).background(DarkColours.surface).border(1.dp, DarkColours.cardBorder, RoundedCornerShape(Size.corner)).clickable(!s.busy) { model.writeTo(found) }.padding(Space.large),
                Arrangement.spacedBy(Space.medium), Alignment.CenterVertically,
            ) {
                Avatar(nameOf(found), null, 44.dp)
                Column(Modifier.weight(1f)) {
                    Text(nameOf(found), style = MaterialTheme.typography.labelLarge)
                    Text("@" + found.username, color = DarkColours.textSecondary, style = MaterialTheme.typography.bodySmall)
                }
                Text(stringResource(R.string.new_write), color = DarkColours.accent, style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@Composable
private fun Request(s: ChatState, model: ChatModel) = Page({
    if (s.problem != null) Notice(problem(s.problem)!!, true)
    MainButton(stringResource(R.string.request_accept), s.busy, onClick = model::accept)
    OtherButton(stringResource(R.string.request_decline), !s.busy, model::decline)
}) {
    StepBar(null, model::back)
    Column(Modifier.fillMaxWidth().padding(top = Space.section), Arrangement.spacedBy(Space.medium), Alignment.CenterHorizontally) {
        Avatar(nameOf(s.person), null, 96.dp)
        Text(nameOf(s.person), Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
        s.person?.username?.let { Text("@$it", color = DarkColours.accent, style = MaterialTheme.typography.labelLarge) }
        Text(stringResource(R.string.request_about), color = DarkColours.textSecondary, textAlign = TextAlign.Center)
    }
}

@Composable
private fun Talk(s: ChatState, model: ChatModel) = Frame {
    val name = nameOf(s.person)
    TopBar(model::back) {
        Avatar(name, remember(s.row?.person?.photo) { s.row?.let(model::photo) }, 36.dp, description = null)
        Column(Modifier.weight(1f)) {
            Text(name, Modifier.semantics { heading() }, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleLarge)
            s.person?.username?.let { Text("@$it", color = DarkColours.textSecondary, maxLines = 1, style = MaterialTheme.typography.bodySmall) }
        }
    }
    Offline(s)
    val lines = s.lines
    if (lines == null) Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) { if (s.problem == null) CircularProgressIndicator() }
    else Lines(s, lines, model, Modifier.weight(1f))
    if (s.problem != null) Notice(problem(s.problem)!!, true, Modifier.padding(horizontal = Space.listMargin, vertical = Space.small))
    Write(s, name, model)
}

@Composable
private fun Lines(s: ChatState, lines: List<Line>, model: ChatModel, modifier: Modifier) {
    val newest = remember(lines) { lines.filter { it.shows != Shows.NOTHING }.asReversed() }
    val list = rememberLazyListState()
    val nearTop by remember(newest.size) { derivedStateOf { (list.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0) >= newest.size - 5 } }
    LaunchedEffect(nearTop, s.loadingOlder) { if (nearTop && !s.beginning && !s.loadingOlder && s.chat != null) model.older() }
    // My own new message is always shown. Others only move the list if the person is already at the end.
    LaunchedEffect(newest.firstOrNull()?.key) { if (newest.firstOrNull()?.mine == true || list.firstVisibleItemIndex <= 1) list.scrollToItem(0) }
    LazyColumn(modifier.fillMaxWidth(), list, PaddingValues(Space.large), reverseLayout = true, verticalArrangement = Arrangement.spacedBy(Space.small, Alignment.Bottom)) {
        if (s.row?.accepted != true && !(s.chat != null && s.row == null)) item("waiting") { Middle(stringResource(if (s.chat == null) R.string.talk_first else R.string.talk_waiting, nameOf(s.person))) }
        itemsIndexed(newest, { _, it -> it.key }) { i, line ->
            Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(Space.small)) {
                if (newest.getOrNull(i + 1)?.let { dayOf(it.at) } != dayOf(line.at)) Middle(whenLong(line.at), true)
                Bubble(line, model)
            }
        }
        if (s.loadingOlder) item("older") { Box(Modifier.fillMaxWidth(), Alignment.Center) { CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp) } }
    }
}

@Composable
private fun Middle(text: String, day: Boolean = false) = Box(Modifier.fillMaxWidth(), Alignment.Center) {
    Text(text, Modifier.background(DarkColours.infoNote, RoundedCornerShape(Size.corner)).padding(horizontal = Space.medium, vertical = 6.dp).semantics { if (day) heading() }, DarkColours.textSecondary, textAlign = TextAlign.Center, style = if (day) MaterialTheme.typography.labelSmall else MaterialTheme.typography.bodySmall)
}

@Composable
private fun Bubble(line: Line, model: ChatModel) = BoxWithConstraints(Modifier.fillMaxWidth(), if (line.mine) Alignment.CenterEnd else Alignment.CenterStart) {
    var menu by remember { mutableStateOf(false) }
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val failed = line.mine && line.sending == Sending.FAILED
    val hasMenu = failed || line.shows == Shows.TEXT
    val round = Size.bubbleCorner
    val shape = RoundedCornerShape(round, round, if (line.mine) 4.dp else round, if (line.mine) round else 4.dp)
    val normal = line.shows == Shows.TEXT
    Column(Modifier.widthIn(max = maxWidth * 0.84f), Arrangement.spacedBy(4.dp), if (line.mine) Alignment.End else Alignment.Start) {
        Box {
            val options = stringResource(R.string.message_options)
            Text(
                shown(line.shows, line.text).orEmpty(),
                Modifier.clip(shape).background(if (line.mine) DarkColours.accent else DarkColours.incomingBubble)
                    .then(if (hasMenu) Modifier.combinedClickable(onLongClickLabel = options, onLongClick = { menu = true }, onClickLabel = options.takeIf { failed }) { if (failed) menu = true } else Modifier)
                    .padding(horizontal = Space.medium, vertical = 9.dp),
                if (line.mine) DarkColours.onAccent else if (normal) DarkColours.text else DarkColours.textSecondary,
            )
            DropdownMenu(menu, { menu = false }, containerColor = DarkColours.surface) {
                @Composable fun option(@StringRes text: Int, act: () -> Unit) = DropdownMenuItem({ Text(stringResource(text)) }, { menu = false; act() })
                if (failed) { option(R.string.try_again) { model.retry(line) }; option(R.string.message_delete) { model.remove(line) } }
                if (normal) option(R.string.message_copy) { scope.launch { clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("", line.text))) } }
            }
        }
        Row(Modifier.padding(horizontal = 4.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            if (failed) Text(stringResource(R.string.message_failed), Modifier.weight(1f, false), color = DarkColours.danger, style = MaterialTheme.typography.labelSmall)
            else Text(DateFormat.getTimeFormat(LocalContext.current).format(Date(line.at)), color = DarkColours.textSecondary, style = MaterialTheme.typography.labelSmall)
            if (line.mine) State(line.sending)
        }
    }
}

/** A small picture and words for screen readers, so colour is never the only sign (BR-15). */
@Composable
private fun State(s: Sending) {
    val (icon, words) = when (s) {
        Sending.WAITING -> R.drawable.ic_clock to R.string.state_waiting
        Sending.SENT -> R.drawable.ic_sent to R.string.state_sent
        Sending.DELIVERED -> R.drawable.ic_delivered to R.string.state_delivered
        Sending.READ -> R.drawable.ic_delivered to R.string.state_read
        Sending.FAILED -> R.drawable.ic_failed to R.string.state_failed
    }
    Icon(painterResource(icon), stringResource(words), Modifier.size(15.dp), when (s) { Sending.READ -> DarkColours.accent; Sending.FAILED -> DarkColours.danger; else -> DarkColours.textSecondary })
}

@Composable
private fun Write(s: ChatState, name: String, model: ChatModel) {
    HorizontalDivider(color = DarkColours.divider)
    Row(Modifier.fillMaxWidth().padding(Space.medium), Arrangement.spacedBy(Space.medium), Alignment.Bottom) {
        val label = stringResource(R.string.message_field, name)
        BasicTextField(
            s.typed, model::type, Modifier.weight(1f).semantics { contentDescription = label }, textStyle = MaterialTheme.typography.bodyLarge.copy(color = DarkColours.text), maxLines = 5,
            keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences), cursorBrush = SolidColor(DarkColours.accent),
            decorationBox = { inner ->
                Box(Modifier.fillMaxWidth().heightIn(min = Size.touch).background(DarkColours.surface, RoundedCornerShape(24.dp)).border(1.dp, DarkColours.fieldBorder, RoundedCornerShape(24.dp)).padding(horizontal = Space.large, vertical = 12.dp), Alignment.CenterStart) {
                    if (s.typed.isEmpty()) Text(stringResource(R.string.message_hint), Modifier.clearAndSetSemantics {}, DarkColours.placeholder)
                    inner()
                }
            },
        )
        val ready = s.typed.isNotBlank() && !s.busy && (s.chat == null || s.lines != null)
        IconButton(model::send, Modifier.size(Size.touch), ready, IconButtonDefaults.iconButtonColors(DarkColours.accent, DarkColours.onAccent, DarkColours.surface, DarkColours.textSecondary), shape = CircleShape) {
            if (s.busy) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp) else Icon(painterResource(R.drawable.ic_send), stringResource(R.string.message_send), Modifier.size(22.dp))
        }
    }
}

private fun dayOf(at: Long): LocalDate = Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()).toLocalDate()

/** For the list: a time today, then a day, then a date. */
@Composable
private fun whenShort(at: Long): String {
    val day = dayOf(at)
    val today = LocalDate.now()
    return when {
        day >= today -> DateFormat.getTimeFormat(LocalContext.current).format(Date(at))
        day == today.minusDays(1) -> stringResource(R.string.yesterday)
        day > today.minusDays(7) -> day.dayOfWeek.getDisplayName(DayStyle.SHORT, LocalConfiguration.current.locales[0])
        else -> DateFormat.getDateFormat(LocalContext.current).format(Date(at))
    }
}
@Composable
private fun whenLong(at: Long): String = when (dayOf(at)) {
    LocalDate.now() -> stringResource(R.string.today)
    LocalDate.now().minusDays(1) -> stringResource(R.string.yesterday)
    else -> DateFormat.getMediumDateFormat(LocalContext.current).format(Date(at))
}
