package online.whisprr.app.ui

import android.app.Activity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import online.whisprr.app.WhisprrApp
import online.whisprr.app.signup.SignUp
import online.whisprr.app.signup.Step

/** The app people see. */
@Composable
fun Main(activity: Activity, extra: @Composable () -> Unit = {}) {
    val app = activity.application as WhisprrApp
    val model = viewModel<SignUp>(factory = viewModelFactory { initializer { SignUp(app.people, createSavedStateHandle()) } })
    val state by model.state.collectAsStateWithLifecycle()
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(state.page) { state.page?.let { model.pageOpened(); CustomTabsIntent.Builder().build().launchUrl(activity, it.toUri()) } }
    LaunchedEffect(Unit) {
        model.state.first { it.step != Step.Opening }
        for (address in app.returned) model.returned(address)
    }
    LaunchedEffect(owner) {
        // Coming back without a result means that the page was closed. A result arrives before this wait ends.
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { delay(1500); model.cameBackWithoutSigningIn() }
    }
    SignUpScreens(state, model, extra)
}
