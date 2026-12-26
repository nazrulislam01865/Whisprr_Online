package online.whisprr.connector

import java.io.File
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import org.matrix.rustcomponents.sdk.EncryptedMessage
import org.matrix.rustcomponents.sdk.EventOrTransactionId
import org.matrix.rustcomponents.sdk.EventSendState
import org.matrix.rustcomponents.sdk.EventTimelineItem
import org.matrix.rustcomponents.sdk.ImageInfo
import org.matrix.rustcomponents.sdk.MediaSource
import org.matrix.rustcomponents.sdk.MessageType
import org.matrix.rustcomponents.sdk.MsgLikeKind
import org.matrix.rustcomponents.sdk.Room
import org.matrix.rustcomponents.sdk.TaskHandle
import org.matrix.rustcomponents.sdk.TextMessageContent
import org.matrix.rustcomponents.sdk.Timeline
import org.matrix.rustcomponents.sdk.TimelineDiff
import org.matrix.rustcomponents.sdk.TimelineItem
import org.matrix.rustcomponents.sdk.TimelineItemContent
import org.matrix.rustcomponents.sdk.TimelineListener
import org.matrix.rustcomponents.sdk.UploadParameters
import org.matrix.rustcomponents.sdk.UploadSource

enum class Sending { WAITING, FAILED, SENT }

/** One message. [text] is null while it cannot be opened. */
class Message internal constructor(val key: String, val id: String?, val sender: String, val mine: Boolean, val sentAt: Long, val text: String?, val sending: Sending, internal val photo: MediaSource?, internal val waitsFor: String?) {
    val hasPhoto get() = photo != null
}

class Chat internal constructor(private val account: Account, private val room: Room) {
    val id: String = room.id()
    // One entry for each row the library keeps. Rows that are not messages, such as dates, are null.
    private val rows = mutableListOf<Message?>()
    private val shown = MutableStateFlow<List<Message>>(emptyList())
    val messages: StateFlow<List<Message>> = shown
    private lateinit var timeline: Timeline
    private lateinit var listening: TaskHandle
    private lateinit var retrying: Job

    internal suspend fun start() {
        timeline = room.timeline()
        listening = timeline.addListener(object : TimelineListener {
            override fun onUpdate(diff: List<TimelineDiff>) = synchronized(rows) {
                diff.forEach(::apply)
                shown.value = rows.filterNotNull()
            }
        })
        retrying = account.scope.launch { retry() }
    }

    /**
     * A message can arrive before its key, or before the sender's signature is known. The library does not always try
     * such messages again, so this does: soon at first, then less often.
     */
    private suspend fun retry() {
        var pause = 1_000L
        var last = emptySet<String>()
        while (true) {
            val waiting = shown.first { all -> all.any { it.waitsFor != null } }.mapNotNullTo(HashSet()) { it.waitsFor }
            if (waiting != last) pause = 1_000L
            last = waiting
            timeline.retryDecryption(waiting.toList())
            delay(pause)
            pause = (pause * 2).coerceAtMost(300_000L)
        }
    }

    /** Sent when there is a connection. The library keeps it on the phone and retries without sending it twice. */
    suspend fun send(text: String) {
        timeline.send(timeline.createMessageContent(MessageType.Text(TextMessageContent(text, null)))!!)
    }

    suspend fun sendPhoto(bytes: ByteArray, type: String, width: Int, height: Int) {
        timeline.sendImage(
            UploadParameters(UploadSource.Data(bytes, "photo"), null, null, null, null), null,
            ImageInfo(height.toULong(), width.toULong(), type, bytes.size.toULong(), null, null, null, false),
        ).join()
    }

    suspend fun photo(m: Message): ByteArray = account.client.getMediaContent(m.photo!!, null)

    /** Loads older messages. Returns true when the beginning of the chat has been reached. */
    suspend fun loadOlder(count: Int = 50): Boolean = timeline.paginateBackwards(count.toUShort())

    fun close() { retrying.cancel(); listening.cancel(); timeline.close() }

    private fun apply(d: TimelineDiff) {
        when (d) {
            is TimelineDiff.Append -> d.values.mapTo(rows, ::read)
            is TimelineDiff.Clear -> rows.clear()
            is TimelineDiff.PushFront -> rows.add(0, read(d.value))
            is TimelineDiff.PushBack -> rows += read(d.value)
            is TimelineDiff.PopFront -> rows.removeAt(0)
            is TimelineDiff.PopBack -> rows.removeAt(rows.lastIndex)
            is TimelineDiff.Insert -> rows.add(d.index.toInt(), read(d.value))
            is TimelineDiff.Set -> rows[d.index.toInt()] = read(d.value)
            is TimelineDiff.Remove -> rows.removeAt(d.index.toInt())
            is TimelineDiff.Truncate -> while (rows.size > d.length.toInt()) rows.removeAt(rows.lastIndex)
            is TimelineDiff.Reset -> { rows.clear(); d.values.mapTo(rows, ::read) }
        }
    }

    private fun read(item: TimelineItem): Message? = item.asEvent()?.let { message(item.uniqueId().id, it) }

    private fun message(key: String, e: EventTimelineItem): Message? {
        val content = e.content as? TimelineItemContent.MsgLike ?: return null
        val sending = when (e.localSendState) {
            is EventSendState.NotSentYet -> Sending.WAITING
            is EventSendState.SendingFailed -> Sending.FAILED
            else -> Sending.SENT
        }
        val id = (e.eventOrTransactionId as? EventOrTransactionId.EventId)?.eventId
        fun make(text: String?, photo: MediaSource? = null, waitsFor: String? = null) = Message(key, id, e.sender, e.isOwn, e.timestamp.toLong(), text, sending, photo, waitsFor)
        return when (val kind = content.content.kind) {
            is MsgLikeKind.Message -> make(kind.content.body, (kind.content.msgType as? MessageType.Image)?.content?.source)
            is MsgLikeKind.UnableToDecrypt -> make(null, waitsFor = (kind.msg as? EncryptedMessage.MegolmV1AesSha2)?.sessionId)
            else -> null
        }
    }
}
