package online.whisprr.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.fragment.app.FragmentActivity
import online.whisprr.app.phonetests.StartScreen
import online.whisprr.app.ui.theme.WhisprrTheme

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) receive(intent)
        setContent { WhisprrTheme { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { StartScreen(this) } } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        receive(intent)
    }

    private fun receive(intent: Intent) {
        val address = intent.dataString ?: return
        if (intent.action == Intent.ACTION_VIEW && address.startsWith(WhisprrApp.RETURN_ADDRESS)) (application as WhisprrApp).returned.trySend(address)
    }
}
