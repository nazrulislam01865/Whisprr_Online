package online.whisprr.app.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val colours = darkColorScheme(
    primary = DarkColours.accent, onPrimary = DarkColours.onAccent,
    background = DarkColours.background, onBackground = DarkColours.text,
    surface = DarkColours.surface, onSurface = DarkColours.text,
    surfaceVariant = DarkColours.incomingBubble, onSurfaceVariant = DarkColours.textSecondary,
    secondaryContainer = DarkColours.selectedChip, onSecondaryContainer = DarkColours.accent,
    outline = DarkColours.fieldBorder, outlineVariant = DarkColours.divider,
    error = DarkColours.danger, onError = DarkColours.onAccent,
)
private val type = Typography(displaySmall = Type.heading, headlineSmall = Type.section, titleLarge = Type.title, bodyLarge = Type.body, bodyMedium = Type.body, bodySmall = Type.small, labelLarge = Type.bodyStrong, labelSmall = Type.label)

/** The dark theme. A light theme only needs a second set of colours in design/tokens. */
@Composable
fun WhisprrTheme(content: @Composable () -> Unit) {
    MaterialTheme(colours, Shapes(small = RoundedCornerShape(Size.corner), medium = RoundedCornerShape(Size.corner), large = RoundedCornerShape(Size.bubbleCorner)), type, content)
}
