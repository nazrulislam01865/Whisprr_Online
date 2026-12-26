package online.whisprr.connector

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The example values were made by a separate program, not by this code. The emulator tests check against the real library. */
class SecretsTest {
    private val example = Json.parseToJsonElement(
        """
{
  "typed": "EsT1 t3bE JPZs Bz9H xApv jfQh PY9X gmGM bhbN Kz2L 2t9n aeKB",
  "about": {
    "iv": "CRAXHiUsMzpBSE9WXWRrcg",
    "mac": "vUBPSNR4bmxvmYNRUFNYQAmEK2HFK2oY3P481TF7sx4"
  },
  "secret": {
    "iv": "FBsiKTA3PkVMU1phaG92fQ",
    "ciphertext": "twOFoek",
    "mac": "EMQMqX+1kTlLXZThcG1Qj5cQu5mvv/ODRPI3oYZCZ4A"
  },
  "backupKey": "KC82PURLUllgZ251fIOKkZifpq20u8LJ0Nfe5ezz+gE",
  "backupPublic": "DXU/rvfbp/kx7urqI72GNxjyPOYZ/QA0r/7QzJcIli8",
  "session": {
    "ephemeral": "twkAHKzukP6toa49f0kdtuBtwPAsN892MZpt/c+mvA8",
    "ciphertext": "722u0pDsPVbaUQDgHwi38a37mCUfq31AB5/TbNG9mxQ",
    "mac": "stQdd3RIw94"
  }
}
        """,
    ) as JsonObject
    private val key = RecoveryKey.parse(example.text("typed")!!)!!

    @Test fun opensWhatAnotherProgramLocked() {
        assertTrue(key.fits(example.obj("about")!!))
        assertEquals("hello", key.open("m.megolm_backup.v1", example.obj("secret")!!))
    }

    @Test fun refusesTheWrongNameOrChangedData() {
        val secret = example.obj("secret")!!
        assertNull(key.open("m.cross_signing.master", secret))
        assertNull(key.open("m.megolm_backup.v1", JsonObject(secret + ("ciphertext" to JsonPrimitive("aGVsbG8")))))
    }

    @Test fun sealedSecretsOpenAgainAndNeverRepeat() {
        val a = key.seal("x", "secret")
        assertEquals("secret", key.open("x", a))
        assertFalse(a == key.seal("x", "secret"))
    }

    @Test fun findsTypingMistakes() {
        val typed = example.text("typed")!!
        assertNotNull(RecoveryKey.parse("  " + typed.replace(" ", "") + "\n"))
        for (bad in listOf("", "hello", "0", typed.dropLast(1), typed + "1", typed.replaceFirst('E', 'F'))) assertNull(bad, RecoveryKey.parse(bad))
        for (i in typed.indices) if (typed[i] != ' ') assertNull(RecoveryKey.parse(typed.replaceRange(i, i + 1, if (typed[i] == '2') "3" else "2")))
    }

    @Test fun opensABackedUpKey() {
        val backup = BackupKey(example.text("backupKey")!!.fromBase64())
        assertEquals(example.text("backupPublic"), backup.public)
        assertEquals("abc", backup.open(example.obj("session")!!)!!.text("session_key"))
        assertNull(BackupKey(ByteArray(32) { 5 }).open(example.obj("session")!!))
    }

    @Test fun keyFilesNeedTheirPassword() {
        val keys = listOf(JsonObject(mapOf("session_id" to JsonPrimitive("a"))), JsonObject(mapOf("session_id" to JsonPrimitive("b"))))
        val file = KeyFile.write(keys, "right")
        assertEquals(keys, KeyFile.read(file, "right"))
        assertTrue(runCatching { KeyFile.read(file, "wrong") }.isFailure)
    }
}
