package online.whisprr.app

import android.app.Application
import java.io.File
import kotlinx.coroutines.channels.Channel
import online.whisprr.app.signup.RealPeople
import online.whisprr.connector.Connector
import online.whisprr.connector.Servers

class WhisprrApp : Application() {
    // Local system only. The hosted test server gets its own build type.
    val servers = Servers("http://localhost:9000", "http://localhost:8080", "http://localhost:8009", "01KDB0000000000000ANDR0D00", RETURN_ADDRESS)
    val people by lazy { RealPeople(Connector(servers, File(noBackupFilesDir, "account"))) }

    /** Addresses the phone's browser returned to after signing in. */
    val returned = Channel<String>(Channel.CONFLATED)

    companion object { const val RETURN_ADDRESS = "online.whisprr.app:/signed-in" }
}
