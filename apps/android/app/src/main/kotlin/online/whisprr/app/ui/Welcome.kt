package online.whisprr.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import online.whisprr.app.R
import online.whisprr.app.signup.SignUpState
import online.whisprr.app.ui.theme.DarkColours
import online.whisprr.app.ui.theme.Space

@Composable
fun Welcome(s: SignUpState, onStart: () -> Unit, onPaper: (Int) -> Unit, extra: @Composable () -> Unit) = Page({
    MainButton(stringResource(R.string.welcome_start), onClick = onStart)
    extra()
    Papers(onPaper)
}) {
    Row(Modifier.padding(vertical = Space.small), Arrangement.spacedBy(Space.medium), Alignment.CenterVertically) {
        Mark(36.dp)
        Text(stringResource(R.string.app_name), style = MaterialTheme.typography.headlineSmall)
    }
    if (s.problem != null) Notice(stringResource(s.problem.text), true, Modifier.padding(vertical = Space.small))
    Picture()
    Heading(stringResource(R.string.welcome_label), stringResource(R.string.welcome_title), stringResource(R.string.welcome_about))
}

/** Placeholder until there is a logo. */
@Composable
fun Mark(size: Dp) = Box(Modifier.size(size).background(DarkColours.accent, RoundedCornerShape(size / 3.4f)), Alignment.Center) {
    Icon(painterResource(R.drawable.ic_chat), null, Modifier.size(size / 2), DarkColours.onAccent)
}

/** Decoration only: screen readers skip it, and it keeps its size when text grows. */
@Composable
private fun Picture() = Box(
    Modifier.padding(top = Space.small).fillMaxWidth().height(250.dp).clip(RoundedCornerShape(28.dp)).background(Brush.radialGradient(listOf(Color(0xFF3B5128), Color(0xFF1E2A26)), Offset(700f, 100f), 900f)).border(1.dp, Color(0xFF4C6338), RoundedCornerShape(28.dp)).clearAndSetSemantics {},
) {
    Canvas(Modifier.fillMaxSize()) {
        drawCircle(Color(0xFF6E8E45), 62.dp.toPx(), Offset(size.width - 28.dp.toPx(), 32.dp.toPx()), style = Stroke(20.dp.toPx()))
        for (r in listOf(108, 136)) drawCircle(Color(0xFF9DBB5E), r.dp.toPx(), Offset(8.dp.toPx(), size.height - 12.dp.toPx()), style = Stroke(1.2f.dp.toPx()))
        star(Offset(46.dp.toPx(), 50.dp.toPx()), 14.dp.toPx(), Color(0xFF9DBFA0))
        star(Offset(size.width - 34.dp.toPx(), size.height - 52.dp.toPx()), 23.dp.toPx(), DarkColours.accent)
    }
    CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1f)) {
        Bubble(R.string.welcome_bubble_1, 28.dp, 70.dp, -6f, false)
        Bubble(R.string.welcome_bubble_2, 56.dp, 112.dp, -6f, true)
        Bubble(R.string.welcome_bubble_3, 36.dp, 160.dp, -6f, false)
    }
}

@Composable
private fun BoxScope.Bubble(text: Int, x: Dp, y: Dp, turn: Float, mine: Boolean) = Text(
    stringResource(text), Modifier.offset(x, y).rotate(turn).background(if (mine) DarkColours.accent else Color(0xFF2B3A33), RoundedCornerShape(14.dp)).padding(horizontal = 12.dp, vertical = 9.dp),
    color = if (mine) DarkColours.onAccent else DarkColours.text, style = MaterialTheme.typography.labelLarge, maxLines = 1,
)

private fun DrawScope.star(at: Offset, r: Float, colour: Color) = drawPath(Path().apply {
    moveTo(at.x, at.y - r)
    for ((dx, dy) in listOf(r to 0f, 0f to r, -r to 0f, 0f to -r)) quadraticTo(at.x, at.y, at.x + dx, at.y + dy)
    close()
}, colour)
