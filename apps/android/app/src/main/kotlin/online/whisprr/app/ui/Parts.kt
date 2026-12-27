package online.whisprr.app.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import online.whisprr.app.R
import online.whisprr.app.ui.theme.DarkColours
import online.whisprr.app.ui.theme.Size
import online.whisprr.app.ui.theme.Space

/** A page with [bottom] at the foot of the screen. With large text or an open keyboard, everything scrolls together. */
@Composable
fun Page(bottom: @Composable ColumnScope.() -> Unit = {}, content: @Composable ColumnScope.() -> Unit) = BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding(), Alignment.TopCenter) {
    Column(
        Modifier.widthIn(max = 520.dp).fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(horizontal = Space.signUpMargin, vertical = Space.small),
        Arrangement.SpaceBetween,
    ) {
        Column(Modifier.fillMaxWidth(), content = content)
        Column(Modifier.fillMaxWidth().padding(top = Space.section), Arrangement.spacedBy(Space.small), Alignment.CenterHorizontally, bottom)
    }
}

/** Back, and how far along sign-up is. */
@Composable
fun StepBar(step: Int?, onBack: (() -> Unit)?) = Row(Modifier.fillMaxWidth().heightIn(min = Size.touch), Arrangement.SpaceBetween, Alignment.CenterVertically) {
    if (onBack != null) RoundIcon(R.drawable.ic_back, stringResource(R.string.back), onBack) else Box(Modifier.size(Size.touch))
    if (step != null) Row(Modifier.clearAndSetSemantics {}, Arrangement.spacedBy(4.dp)) {
        for (i in 1..4) Box(Modifier.size(if (i == step) 24.dp else 13.dp, 4.dp).background(if (i == step) DarkColours.accent else if (i < step) DarkColours.accent.copy(alpha = 0.55f) else DarkColours.cardBorder, CircleShape))
    }
}

@Composable
fun RoundIcon(@DrawableRes icon: Int, name: String, onClick: () -> Unit, modifier: Modifier = Modifier, colour: Color = DarkColours.incomingBubble) = IconButton(
    onClick, modifier.size(Size.touch), shape = RoundedCornerShape(Size.corner),
    colors = IconButtonDefaults.iconButtonColors(containerColor = colour, contentColor = DarkColours.text),
) { Icon(painterResource(icon), name, Modifier.size(20.dp)) }

@Composable
fun Heading(label: String, title: String, about: String) {
    Text(label.uppercase(), Modifier.padding(top = Space.large), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 1.5.sp))
    // Already large, so it grows only a little with the person's text size. Otherwise single words would be cut.
    val style = MaterialTheme.typography.displaySmall
    val size = with(LocalDensity.current) { minOf(style.fontSize.toDp(), 50.dp).toSp() }
    Text(title, Modifier.padding(top = Space.small).semantics { heading() }, style = style.copy(fontSize = size, lineHeight = size * 1.1, letterSpacing = (-1.2).sp))
    Text(about, Modifier.padding(top = Space.medium), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
}

@Composable
fun MainButton(text: String, busy: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) = Button(
    { if (!busy) onClick() }, Modifier.fillMaxWidth().heightIn(min = Size.button), enabled, RoundedCornerShape(Size.corner),
    ButtonDefaults.buttonColors(disabledContainerColor = DarkColours.surface, disabledContentColor = DarkColours.textSecondary),
) {
    val waiting = stringResource(R.string.working)
    if (busy) CircularProgressIndicator(Modifier.size(20.dp).semantics { contentDescription = waiting }, DarkColours.onAccent, 2.dp) else Text(text, textAlign = TextAlign.Center)
}

@Composable
fun OtherButton(text: String, enabled: Boolean = true, onClick: () -> Unit) = OutlinedButton(
    onClick, Modifier.fillMaxWidth().heightIn(min = Size.button), enabled, RoundedCornerShape(Size.corner),
    ButtonDefaults.outlinedButtonColors(containerColor = DarkColours.surface, contentColor = DarkColours.text, disabledContentColor = DarkColours.textSecondary), border = BorderStroke(1.dp, DarkColours.cardBorder),
) { Text(text, textAlign = TextAlign.Center) }

/** [below] explains the field: a rule, a result or a problem. Screen readers say it when it changes. */
@Composable
fun Field(
    label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, hint: String = "", below: String? = null, wrong: Boolean = false, good: Boolean = false,
    keyboard: KeyboardOptions = KeyboardOptions.Default, onDone: (() -> Unit)? = null, lines: Int = 1, style: TextStyle = MaterialTheme.typography.bodyLarge, before: (@Composable RowScope.() -> Unit)? = null,
) {
    var focused by remember { mutableStateOf(false) }
    val edge = when { wrong -> DarkColours.danger; focused -> DarkColours.accent; else -> DarkColours.fieldBorder }
    val shape = RoundedCornerShape(Size.corner)
    Column(Modifier.fillMaxWidth().padding(top = Space.section - Space.small), Arrangement.spacedBy(Space.small)) {
        Text(label, Modifier.clearAndSetSemantics {}, style = MaterialTheme.typography.labelLarge)
        BasicTextField(
            value, onChange, modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused }.semantics { contentDescription = label },
            textStyle = style.copy(color = DarkColours.text), singleLine = lines == 1, minLines = lines, maxLines = if (lines == 1) 1 else 6, keyboardOptions = keyboard, keyboardActions = KeyboardActions { onDone?.invoke() }, cursorBrush = SolidColor(DarkColours.accent),
            decorationBox = { inner ->
                Row(Modifier.fillMaxWidth().heightIn(min = Size.signUpField).background(DarkColours.surface, shape).border(if (focused || wrong) 2.dp else 1.dp, edge, shape).padding(horizontal = Space.large, vertical = Space.medium), verticalAlignment = if (lines == 1) Alignment.CenterVertically else Alignment.Top) {
                    before?.invoke(this)
                    Box(Modifier.weight(1f), propagateMinConstraints = true) {
                        if (value.isEmpty()) Text(hint, Modifier.clearAndSetSemantics {}, color = DarkColours.placeholder, maxLines = lines, style = style)
                        inner()
                    }
                }
            },
        )
        if (below != null) Text(below, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = if (wrong) DarkColours.danger else if (good) DarkColours.accent else DarkColours.textSecondary, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
fun Notice(text: String, wrong: Boolean, modifier: Modifier = Modifier) = Text(
    text, modifier.fillMaxWidth().background(DarkColours.infoNote, RoundedCornerShape(Size.corner)).padding(Space.large).semantics { liveRegion = LiveRegionMode.Polite },
    color = if (wrong) DarkColours.danger else DarkColours.text, style = MaterialTheme.typography.bodySmall,
)

/** The photo, or the first letters of the name. */
@Composable
fun Avatar(name: String, photo: ByteArray?, size: Dp, modifier: Modifier = Modifier, description: String? = stringResource(R.string.photo_yours)) = Box(modifier.size(size).clip(CircleShape).background(DarkColours.selectedChip).border(1.dp, DarkColours.fieldBorder, CircleShape), Alignment.Center) {
    val picture = remember(photo) { photo?.let { android.graphics.BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }
    if (picture != null) Image(picture, description, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    else Text(initials(name), Modifier.clearAndSetSemantics {}, color = Color(0xFFDCEBAF), style = MaterialTheme.typography.titleLarge.copy(fontSize = with(LocalDensity.current) { (size * 0.34f).toSp() }))
}

/** Whole characters as people see them, so Bangla vowel signs and emoji stay together. */
fun initials(name: String): String {
    val first = { word: String -> java.text.BreakIterator.getCharacterInstance().run { setText(word); word.substring(0, next().coerceAtLeast(0)) } }
    val words = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    return (listOfNotNull(words.firstOrNull()) + listOfNotNull(words.drop(1).lastOrNull())).joinToString("") { first(it).uppercase() }
}

@Composable
fun Gap(size: Dp) = Box(Modifier.height(size).width(size))
