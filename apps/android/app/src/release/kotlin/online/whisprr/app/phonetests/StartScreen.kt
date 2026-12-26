package online.whisprr.app.phonetests

import androidx.compose.runtime.Composable
import androidx.fragment.app.FragmentActivity
import online.whisprr.app.ui.Main

/** Released builds have no phone tests. */
@Composable
fun StartScreen(activity: FragmentActivity) = Main(activity)
