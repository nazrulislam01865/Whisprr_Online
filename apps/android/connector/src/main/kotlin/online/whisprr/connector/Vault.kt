package online.whisprr.connector

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Small files locked by a key that never leaves the phone's secure hardware. */
internal class Vault(private val folder: File) {
    fun write(name: String, value: ByteArray) {
        folder.mkdirs()
        val c = Cipher.getInstance(MODE).apply { init(Cipher.ENCRYPT_MODE, key()); updateAAD(name.toByteArray()) }
        val sealed = c.doFinal(value)
        val file = AtomicFile(File(folder, name))
        val out = file.startWrite()
        try {
            out.write(c.iv + sealed)
            file.finishWrite(out)
        } catch (e: Exception) {
            file.failWrite(out)
            throw e
        }
    }

    fun read(name: String): ByteArray? {
        val file = AtomicFile(File(folder, name))
        if (!file.baseFile.exists()) return null
        val all = file.readFully()
        return Cipher.getInstance(MODE).run { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, all, 0, 12)); updateAAD(name.toByteArray()); doFinal(all, 12, all.size - 12) }
    }

    fun delete(name: String) = AtomicFile(File(folder, name)).delete()

    private fun key(): SecretKey = synchronized(Vault) {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(ALIAS, null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
            generateKey()
        }
    }

    private companion object {
        const val ALIAS = "whisprr-storage"
        const val MODE = "AES/GCM/NoPadding"
    }
}
