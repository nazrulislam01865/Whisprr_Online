package online.whisprr.app.phonetests

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.net.Uri
import android.util.Size as Pixels
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.browser.customtabs.CustomTabsIntent
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.credentials.CreatePasswordRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPasswordOption
import androidx.credentials.PasswordCredential
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialException
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.lifecycleScope
import com.google.zxing.BinaryBitmap
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.ResultMetadataType
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import kotlin.coroutines.resume
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import online.whisprr.app.ui.Main
import online.whisprr.app.ui.theme.Space

/** The person with the phone. */
private class OnScreen(private val activity: FragmentActivity) : Person {
    var message by mutableStateOf("")
    var question by mutableStateOf<Pair<String, CompletableDeferred<Boolean>>?>(null)
    var scanning by mutableStateOf<CompletableDeferred<ByteArray>?>(null)

    override fun openPage(address: String) { activity.runOnUiThread { CustomTabsIntent.Builder().build().launchUrl(activity, Uri.parse(address)) } }
    override fun tell(text: String) { message = text }
    override suspend fun scan(): ByteArray = CompletableDeferred<ByteArray>().also { scanning = it }.await().also { scanning = null }
    override suspend fun ask(question: String): Boolean = CompletableDeferred<Boolean>().also { this.question = question to it }.await().also { this.question = null }

    override suspend fun unlock(): Boolean = suspendCancellableCoroutine { c ->
        activity.runOnUiThread {
            BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = c.resume(true)
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { message = "$errString"; c.resume(false) }
            }).authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("Link this browser?").setSubtitle("It will be able to read your chats.").setAllowedAuthenticators(BIOMETRIC_WEAK or DEVICE_CREDENTIAL).build())
        }
    }

    override suspend fun saveKey(key: String): Boolean = try {
        CredentialManager.create(activity).createCredential(activity, CreatePasswordRequest(ID, key))
        true
    } catch (e: CreateCredentialException) {
        message = "Not saved: ${e.type}"
        false
    }

    override suspend fun savedKey(): String? = try {
        (CredentialManager.create(activity).getCredential(activity, GetCredentialRequest(listOf(GetPasswordOption(setOf(ID))))).credential as? PasswordCredential)?.password
    } catch (e: GetCredentialException) {
        message = "Not read: ${e.type}"
        null
    }

    private companion object { const val ID = "Whisprr recovery key (test)" }
}

/**
 * Development builds show the app, with a way into the phone tests. The choice is kept, because one test closes the app.
 * `adb shell am start -n online.whisprr.app/.MainActivity --ez phone-tests true` opens them directly.
 */
@Composable
fun StartScreen(activity: FragmentActivity) {
    val kept = remember { activity.getSharedPreferences("development", Context.MODE_PRIVATE) }
    var testing by remember { mutableStateOf(activity.intent.getBooleanExtra("phone-tests", kept.getBoolean("phone-tests", false))) }
    fun show(tests: Boolean) { kept.edit(commit = true) { putBoolean("phone-tests", tests) }; testing = tests }
    LaunchedEffect(Unit) { show(testing) }
    if (testing) PhoneTests { show(false) } else Main(activity) { TextButton({ show(true) }) { Text("Phone tests") } }
}

/** Texts are not translated, because no user sees them. */
@Composable
private fun PhoneTests(leave: () -> Unit) {
    val activity = LocalActivity.current as FragmentActivity
    val person = remember { OnScreen(activity) }
    var version by remember { mutableIntStateOf(0) }
    val tests = remember { Tests(activity, person) { activity.runOnUiThread { version++ } } }
    var job by remember { mutableStateOf<Job?>(null) }
    fun start(f: suspend () -> Unit) { job = activity.lifecycleScope.launch { try { f() } finally { job = null } } }
    LaunchedEffect(Unit) { start { tests.resume() } }

    person.scanning?.let { Scanner(it); return }
    Column(Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(Space.signUpMargin), Arrangement.spacedBy(Space.medium)) {
        Text("Phone tests", style = MaterialTheme.typography.displaySmall)
        Text("Development build. Start tools/phone-tests/run.sh on the computer first, and run the tests in order.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (person.message.isNotEmpty()) Card(Modifier.fillMaxWidth()) { Text(person.message, Modifier.padding(Space.large), style = MaterialTheme.typography.titleLarge) }
        version.let {
            for (p in Tests.parts) PartCard(p, tests, job == null) { start { person.message = ""; tests.run(p) } }
        }
        TextButton({
            (activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Phone tests", tests.report()))
        }) { Text("Copy the results") }
        TextButton(leave, enabled = job == null) { Text("Leave the phone tests") }
    }
    person.question?.let { (text, answer) ->
        AlertDialog({}, { Button({ answer.complete(true) }) { Text("Yes") } }, dismissButton = { TextButton({ answer.complete(false) }) { Text("No") } }, text = { Text(text) })
    }
}

@Composable
private fun PartCard(p: Tests.Part, tests: Tests, free: Boolean, run: () -> Unit) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Space.large), Arrangement.spacedBy(Space.small)) {
            Text(p.title, style = MaterialTheme.typography.titleLarge)
            Text(p.about, color = MaterialTheme.colorScheme.onSurfaceVariant)
            for ((ok, text) in tests.lines(p)) Text("${when (ok) { true -> "✓"; false -> "✗ FAIL:"; null -> "•" }} $text", color = if (ok == false) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface)
            Row(horizontalArrangement = Arrangement.spacedBy(Space.medium)) { Button(run, enabled = free) { Text(if (tests.outcome(p) == null) "Run" else "Run again") } }
        }
    }
}

@Composable
private fun Scanner(found: CompletableDeferred<ByteArray>) {
    val activity = LocalActivity.current as FragmentActivity
    var allowed by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) allowed = true else found.completeExceptionally(IllegalStateException("the camera is not allowed")) }
    LaunchedEffect(Unit) { ask.launch(Manifest.permission.CAMERA) }
    if (!allowed) return
    val view = remember { PreviewView(activity) }
    LaunchedEffect(Unit) {
        val future = ProcessCameraProvider.getInstance(activity)
        future.addListener({
            val camera = future.get()
            val preview = Preview.Builder().build().apply { surfaceProvider = view.surfaceProvider }
            val analysis = ImageAnalysis.Builder().setResolutionSelector(ResolutionSelector.Builder().setResolutionStrategy(ResolutionStrategy(Pixels(1280, 960), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER)).build()).build()
            val worker = Executors.newSingleThreadExecutor()
            analysis.setAnalyzer(worker) { image ->
                image.use(::readCode)?.let { bytes -> activity.runOnUiThread { camera.unbindAll(); worker.shutdown(); found.complete(bytes) } }
            }
            camera.unbindAll()
            camera.bindToLifecycle(activity, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
        }, ContextCompat.getMainExecutor(activity))
    }
    AndroidView({ view }, Modifier.fillMaxSize())
}

/** The code holds raw bytes, not text, so the original bytes are needed. */
@SuppressLint("UnsafeOptInUsageError")
private fun readCode(image: ImageProxy): ByteArray? {
    val plane = image.planes[0]
    val data = ByteArray(plane.buffer.remaining()).also(plane.buffer::get)
    val source = PlanarYUVLuminanceSource(data, plane.rowStride, image.height, 0, 0, image.width, image.height, false)
    return try {
        @Suppress("UNCHECKED_CAST")
        (QRCodeReader().decode(BinaryBitmap(HybridBinarizer(source))).resultMetadata[ResultMetadataType.BYTE_SEGMENTS] as? List<ByteArray>)?.reduce(ByteArray::plus)
    } catch (_: ReaderException) {
        null
    }
}
