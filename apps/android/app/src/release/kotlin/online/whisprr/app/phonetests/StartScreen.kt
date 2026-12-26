package online.whisprr.app.phonetests

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import online.whisprr.app.R
import online.whisprr.app.ui.theme.Space

/** Released builds have no phone tests. Sign-up (EP-03) replaces this. */
@Composable
fun StartScreen() {
    Column(Modifier.fillMaxSize().padding(Space.signUpMargin), Arrangement.spacedBy(Space.medium, androidx.compose.ui.Alignment.CenterVertically)) {
        Text(stringResource(R.string.welcome_title), style = MaterialTheme.typography.displaySmall)
        Text(stringResource(R.string.welcome_not_ready), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
