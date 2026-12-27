package online.whisprr.connector

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.selects.select
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.matrix.rustcomponents.sdk.GrantQrLoginProgress
import org.matrix.rustcomponents.sdk.GrantQrLoginProgressListener
import org.matrix.rustcomponents.sdk.HumanQrGrantLoginException
import org.matrix.rustcomponents.sdk.QrCodeData
import org.matrix.rustcomponents.sdk.QrCodeDecodeException
import org.matrix.rustcomponents.sdk.SessionVerificationController
import org.matrix.rustcomponents.sdk.SessionVerificationControllerDelegate
import org.matrix.rustcomponents.sdk.SessionVerificationData
import org.matrix.rustcomponents.sdk.SessionVerificationRequestDetails

/** What the person sees and does while linking. */
interface LinkSteps {
    /** The browser asks for this two-digit number. It proves that both screens belong to the same link. */
    fun showNumber(number: String)
    /** Opens the approval page in the phone's browser. Nothing needs to be tapped there. */
    fun openPage(address: String)
}

class LinkFailed(val reason: String) : Exception(reason)

class Browsers internal constructor(private val account: Account) {
    /** Links the browser whose QR code was scanned. Ask for the screen lock before calling this. */
    suspend fun link(scanned: ByteArray, steps: LinkSteps) = supervisorScope {
        val problem = CompletableDeferred<Exception>()
        val scope = this
        val code = try { QrCodeData.fromBytes(scanned) } catch (_: QrCodeDecodeException) { throw LinkFailed("not_our_code") }
        val task = account.client.newGrantLoginWithQrCodeHandler().scan(code, object : GrantQrLoginProgressListener {
            override fun onUpdate(state: GrantQrLoginProgress) {
                when (state) {
                    is GrantQrLoginProgress.EstablishingSecureChannel -> steps.showNumber(state.checkCodeString)
                    is GrantQrLoginProgress.WaitingForAuth -> scope.launch {
                        try {
                            // The service refuses any address that is not our own login page.
                            val page = account.ask("POST", "/v1/devices/approvals", buildJsonObject { put("uri", state.verificationUri) }).text("url")!!
                            steps.openPage(page)
                            state.continuationSender.confirm()
                        } catch (e: Exception) {
                            problem.complete(e)
                        }
                    }
                    else -> Unit
                }
            }
        })
        val done = async {
            try { task.wait() } catch (e: HumanQrGrantLoginException) { throw LinkFailed(e.javaClass.simpleName) }
        }
        try {
            select {
                done.onAwait { }
                problem.onAwait { throw it }
            }
            account.ask("POST", "/v1/devices/approvals/complete")
            Unit
        } finally {
            if (!done.isCompleted) task.cancel()
            done.cancel()
        }
    }

    suspend fun list(): List<String> = (account.ask("GET", "/v1/devices")["browsers"] as JsonArray).map { (it as JsonObject).text("id")!! }
    suspend fun remove(id: String) { account.ask("DELETE", "/v1/devices/${enc(id)}") }
    suspend fun removeAll() { account.ask("DELETE", "/v1/devices") }

    /**
     * On a new phone without the recovery key: asks a linked browser to approve this phone. [same] shows three numbers
     * and returns whether the browser shows the same ones.
     */
    suspend fun askForApproval(same: suspend (String) -> Boolean) = supervisorScope {
        val c: SessionVerificationController = account.client.getSessionVerificationController()
        val end = CompletableDeferred<Unit>()
        val scope = this
        fun fail(why: String) { end.completeExceptionally(LinkFailed(why)) }
        fun step(f: suspend () -> Unit) { scope.launch { try { f() } catch (e: Exception) { end.completeExceptionally(e) } } }
        c.setDelegate(object : SessionVerificationControllerDelegate {
            override fun didReceiveVerificationRequest(details: SessionVerificationRequestDetails) = Unit
            override fun didAcceptVerificationRequest() = step { c.startSasVerification() }
            override fun didStartSasVerification() = Unit
            override fun didReceiveVerificationData(data: SessionVerificationData) = step {
                val numbers = (data as? SessionVerificationData.Decimals)?.values?.joinToString(" ")
                    ?: (data as SessionVerificationData.Emojis).emojis.joinToString(" ") { it.symbol() }
                if (same(numbers)) c.approveVerification() else { c.declineVerification(); fail("different_numbers") }
            }
            override fun didFail() = fail("failed")
            override fun didCancel() = fail("cancelled")
            override fun didFinish() { end.complete(Unit) }
        })
        try {
            c.requestDeviceVerification()
            withTimeout(600_000) { end.await() }
        } finally {
            c.setDelegate(null)
        }
    }
}
