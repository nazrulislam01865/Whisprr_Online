package online.whisprr.app.signup

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.graphics.Rect
import android.net.Uri
import java.io.ByteArrayOutputStream
import java.io.IOException
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val SIDE = 512

/** A small square of the photo. Drawing it anew leaves out hidden details, such as where it was taken. Null if it cannot be opened. */
suspend fun squarePhoto(files: ContentResolver, photo: Uri): ByteArray? = withContext(Dispatchers.IO) {
    try {
        val square = ImageDecoder.decodeBitmap(ImageDecoder.createSource(files, photo)) { decoder, info, _ ->
            val scale = SIDE.toFloat() / min(info.size.width, info.size.height)
            val w = max(SIDE, (info.size.width * scale).toInt())
            val h = max(SIDE, (info.size.height * scale).toInt())
            decoder.setTargetSize(w, h)
            decoder.crop = Rect((w - SIDE) / 2, (h - SIDE) / 2, (w - SIDE) / 2 + SIDE, (h - SIDE) / 2 + SIDE)
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
        ByteArrayOutputStream().also { square.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
    } catch (e: IOException) {
        null
    } catch (e: SecurityException) {
        null
    }
}
