package online.whisprr.connector

import java.io.File
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.matrix.rustcomponents.sdk.BackupState
import org.matrix.rustcomponents.sdk.EnableRecoveryProgress
import org.matrix.rustcomponents.sdk.EnableRecoveryProgressListener

/**
 * Recovery (ADR-19, CR-23 to CR-27). The library's own "replace key" and "start stand-by device" functions are not
 * used: the first leaves the old key working, and the second can destroy collected keys.
 */
class Recovery internal constructor(private val account: Account) {
    private val lock get() = account.client.encryption()

    /** True if a recovery key exists for this account. */
    suspend fun isOn(): Boolean = defaultKey() != null

    /** Turns recovery on and returns the key to show the person. */
    suspend fun turnOn(): String {
        check(!isOn()) { "recovery is already on" }
        val key = lock.enableRecovery(true, null, silent)
        newStandBy(key)
        return key
    }

    /** On a new phone. Wrong or mistyped keys are refused before anything changes. */
    suspend fun recover(typed: String) {
        val id = defaultKey() ?: throw Refused(404, "recovery_off", "Recovery is not turned on for this account.")
        val key = RecoveryKey.parse(typed)
        if (key == null || !key.fits(account.stored(KEY_ENTRY + id))) throw Refused(400, "wrong_key", "This recovery key is not correct.")
        val standBy = if (lock.isDehydratedDeviceSupported()) openStandBy(id, key) else null
        val again = account.backedUp
        // First the keys that the stand-by device collected, then the backup. The library saves the first without
        // comparing, so in the other order they replace better copies and older messages stay locked.
        standBy?.let { lock.rehydrateDehydratedDevice(it) }
        lock.recover(typed)
        if (standBy != null && again) loadBackup(key, id) // an earlier attempt stopped, and the library loads only once
        account.waitForBackup()
        newStandBy(typed, standBy)
    }

    /** Makes a new recovery key. Afterwards the old one opens nothing. */
    suspend fun replaceKey(): String {
        requireEveryKey()
        val old = defaultKey()
        account.vault.write(CHANGING, ByteArray(1))
        removeOld(old)
        val key = lock.enableRecovery(true, null, silent)
        newStandBy(key)
        keepOnly(defaultKey()!!)
        old?.let { account.store(KEY_ENTRY + it, EMPTY) }
        account.ask("POST", "/v1/recovery/key-changed")
        done()
        return key
    }

    suspend fun turnOff() {
        requireEveryKey()
        account.vault.write(CHANGING, ByteArray(1))
        finishTurningOff()
    }

    /** True if the app stopped in the middle of replacing the key or turning recovery off. */
    val interrupted: Boolean get() = File(account.folder, CHANGING).exists()

    /** Completes an interrupted change. Recovery is off afterwards, and the person needs a new key. */
    suspend fun finishTurningOff() {
        removeOld(defaultKey())
        account.ask("POST", "/v1/recovery/key-changed")
        done()
    }

    /** For someone who has lost their key and every device. Allowed once, just after signing in by SMS. */
    suspend fun startFresh() {
        val old = defaultKey()
        account.ask("POST", "/v1/recovery/start-fresh", EMPTY)
        lock.resetIdentity()?.let {
            it.cancel()
            throw Refused(403, "not_allowed", "Please sign in again with a new code first.")
        }
        if (!account.backedUp) lock.enableBackups()
        clear(old)
    }

    /** Copies of the old backup that the Whisprr service keeps for 30 days after starting fresh. */
    suspend fun keptCopies(): Int = (account.ask("GET", "/v1/recovery/old")["copies"] as JsonArray).size

    /** Opens a kept copy with the old key, and returns how many message keys it gave. */
    suspend fun restoreKept(typed: String): Int {
        val key = RecoveryKey.parse(typed) ?: throw Refused(400, "wrong_key", "This recovery key is not correct.")
        var fits = false
        val found = mutableListOf<JsonObject>()
        for (copy in (account.ask("GET", "/v1/recovery/old")["copies"] as JsonArray).map { it as JsonObject }) {
            if (!key.fits(copy.obj("keyInfo")!!)) continue
            val secret = key.open(BACKUP, copy.obj("lockedSecret")?.obj("encrypted")?.obj(copy.text("keyId")!!) ?: continue) ?: continue
            fits = true
            found += open(copy.obj("lockedKeys")!!, BackupKey(secret.fromBase64()))
        }
        if (!fits) throw Refused(400, "wrong_key", "This recovery key does not open the old copy.")
        return import(found)
    }

    // ---- Steps ----

    /** The secret of the current stand-by device, which collects message keys while no phone works. */
    private suspend fun openStandBy(id: String, key: RecoveryKey): String? {
        val locked = account.stored(STAND_BY).obj("encrypted")?.obj(id) ?: return null
        return key.open(STAND_BY, locked) ?: throw Refused(400, "wrong_key", "This recovery key does not open the stand-by device.")
    }

    /** Replaces the stand-by device, which destroys what the old one collected. So its keys must be safe already. */
    private suspend fun newStandBy(typed: String, secret: String? = null) {
        if (!lock.isDehydratedDeviceSupported()) return // experimental on the server: recovery works without it
        val pickle = secret ?: randomBytes(32).base64().also {
            val id = defaultKey()!!
            account.store(STAND_BY, buildJsonObject { put("encrypted", JsonObject(mapOf(id to RecoveryKey.parse(typed)!!.seal(STAND_BY, it)))) })
        }
        lock.createDehydratedDevice(null, pickle)
        announce()
    }

    /** Loads the whole backup. Unlike the stand-by device, this never replaces a better key with a worse one. */
    private suspend fun loadBackup(key: RecoveryKey, id: String) {
        val secret = account.stored(BACKUP).obj("encrypted")?.obj(id)?.let { key.open(BACKUP, it) } ?: return
        val version = account.askMessages("GET", "/room_keys/version").text("version")!!
        account.askMessages("GET", "/room_keys/keys?version=${enc(version)}").obj("rooms")?.let { import(open(it, BackupKey(secret.fromBase64()))) }
    }

    private fun open(rooms: JsonObject, backup: BackupKey): List<JsonObject> = rooms.flatMap { (room, r) ->
        (r as JsonObject).obj("sessions")!!.mapNotNull { (session, k) ->
            (k as JsonObject).obj("session_data")?.let(backup::open)?.let { JsonObject(it + mapOf("room_id" to JsonPrimitive(room), "session_id" to JsonPrimitive(session))) }
        }
    }

    private suspend fun import(keys: List<JsonObject>): Int {
        val password = randomBytes(24).base64()
        return keyFile { file ->
            file.writeText(KeyFile.write(keys, password))
            lock.importRoomKeys(file.path, password).importedCount.toInt()
        }
    }

    /** The server tells contacts about the stand-by device before its keys are stored. Renaming this phone makes them look again. */
    private suspend fun announce() {
        account.askMessages("PUT", "/devices/${enc(account.deviceId)}", buildJsonObject { put("display_name", "Phone") })
    }

    /** Everything the old key could open goes, and messages from now on are saved under a new backup key. */
    private suspend fun removeOld(old: String?) {
        // Deletes the server's backup. Until the new one is filled, the only copy of the keys is on this phone.
        lock.disableRecovery()
        clear(old)
        if (lock.backupState() != BackupState.ENABLED) lock.enableBackups()
        account.waitForBackup()
    }

    private suspend fun clear(old: String?) {
        account.store(DEFAULT_KEY, EMPTY)
        lock.deleteDehydratedDevice()
        for (s in SECRETS) if (account.stored(s).isNotEmpty()) account.store(s, EMPTY)
        old?.let { account.store(KEY_ENTRY + it, EMPTY) }
    }

    private suspend fun keepOnly(id: String) {
        for (s in SECRETS) {
            val all = account.stored(s).obj("encrypted") ?: continue
            val mine = all.obj(id) ?: continue
            if (all.size > 1) account.store(s, buildJsonObject { put("encrypted", JsonObject(mapOf(id to mine))) })
        }
    }

    /** The old backup is about to be deleted, so this phone must already hold every key in it. */
    private suspend fun requireEveryKey() {
        val version = try { account.askMessages("GET", "/room_keys/version").text("version")!! } catch (e: Refused) { if (e.status == 404) return else throw e }
        val password = randomBytes(24).base64()
        val here = keyFile { file ->
            lock.exportRoomKeys(file.path, password)
            KeyFile.read(file.readText(), password).mapTo(HashSet()) { it.text("session_id") }
        }
        val rooms = account.askMessages("GET", "/room_keys/keys?version=${enc(version)}").obj("rooms") ?: return
        val missing = rooms.values.sumOf { r -> (r as JsonObject).obj("sessions")!!.keys.count { it !in here } }
        if (missing > 0) throw Refused(409, "still_loading", "This phone is still loading your message keys. Please try again in a moment.")
    }

    private suspend fun <T> keyFile(use: suspend (File) -> T): T {
        val file = File.createTempFile("keys", null, account.folder)
        try { return use(file) } finally { file.delete() }
    }

    private suspend fun defaultKey(): String? = account.stored(DEFAULT_KEY).text("key")?.takeIf { it.isNotEmpty() }
    private fun done() { File(account.folder, CHANGING).delete() }

    private companion object {
        const val DEFAULT_KEY = "m.secret_storage.default_key"
        const val KEY_ENTRY = "m.secret_storage.key."
        const val BACKUP = "m.megolm_backup.v1"
        const val STAND_BY = "org.matrix.msc3814"
        const val CHANGING = "recovery-changing"
        val SECRETS = listOf(STAND_BY, "m.cross_signing.master", "m.cross_signing.self_signing", "m.cross_signing.user_signing", BACKUP)
        val EMPTY = JsonObject(emptyMap())
        val silent = object : EnableRecoveryProgressListener { override fun onUpdate(status: EnableRecoveryProgress) = Unit }
    }
}
