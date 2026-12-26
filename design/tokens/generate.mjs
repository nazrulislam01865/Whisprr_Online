// Turns tokens.json into code for each app, and refuses colours that are too hard to read.
// `--check` only verifies that the generated files are up to date.
import { readFileSync, writeFileSync } from 'node:fs';

const t = JSON.parse(readFileSync(new URL('tokens.json', import.meta.url), 'utf8')), check = process.argv.includes('--check');
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
for (const [theme, colours] of Object.entries(t.colour)) for (const [a, b, least] of t.minimumContrast) {
  const [x, y] = [light(colours[a]), light(colours[b])].sort((p, q) => q - p), ratio = (x + 0.05) / (y + 0.05);
  if (ratio < least) throw new Error(`${theme}: ${a} on ${b} has contrast ${ratio.toFixed(2)}, below ${least}`);
}
const lines = (o, f) => Object.entries(o).map(f).join('\n');
const kotlin = `// Generated from design/tokens/tokens.json. Do not edit.
package online.whisprr.app.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object DarkColours {
${lines(t.colour.dark, ([k, v]) => `    val ${k} = Color(0xFF${v.slice(1)})`)}
}

object Type {
${lines(t.type, ([k, [size, weight]]) => `    val ${k} = TextStyle(fontSize = ${size}.sp, lineHeight = ${Math.round(size * (size > 20 ? 1.1 : 1.4))}.sp, fontWeight = FontWeight(${weight}))`)}
}

object Space {
${lines(t.space, ([k, v]) => `    val ${k} = ${v}.dp`)}
}

object Size {
${lines(t.size, ([k, v]) => `    val ${k} = ${v}.dp`)}
}
`;
const file = new URL('../../apps/android/app/src/main/kotlin/online/whisprr/app/ui/theme/Tokens.kt', import.meta.url);
if (check) { if (readFileSync(file, 'utf8') !== kotlin) throw new Error('Tokens.kt is out of date. Run: node design/tokens/generate.mjs'); } else writeFileSync(file, kotlin);
