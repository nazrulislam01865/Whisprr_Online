package online.whisprr.connector

import java.io.File
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import org.matrix.rustcomponents.sdk.EncryptedMessage
import org.matrix.rustcomponents.sdk.EventOrTransactionId
import org.matrix.rustcomponents.sdk.EventSendState
import org.matrix.rustcomponents.sdk.EventTimelineItem
import org.matrix.rustcomponents.sdk.ImageInfo
import org.matrix.rustcomponents.sdk.LazyTimelineItemProvider
import org.matrix.rustcomponents.sdk.MediaSource
import org.matrix.rustcomponents.sdk.MessageType
import org.matrix.rustcomponents.sdk.MsgLikeKind
import org.matrix.rustcomponents.sdk.ReceiptType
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

/** [DELIVERED] and [READ] are about the other person. */
enum class Sending { WAITING, FAILED, SENT, DELIVERED, READ }

/** One message. [text] is null while it cannot be opened. */
class Message internal constructor(val key: String, val id: String?, val sender: String, val mine: Boolean, val sentAt: Long, val text: String?, val sending: Sending, internal val photo: MediaSource?, internal val waitsFor: String?, internal val source: LazyTimelineItemProvider, val shows: Shows) {
    val hasPhoto get() = photo != null
    internal fun with(s: Sending) = if (s == sending) this else Message(key, id, sender, mine, sentAt, text, s, photo, waitsFor, source, shows)
}

class Chat internal constructor(private val account: Account, private val room: Room) {
    val id: String = room.id()
    /** A row the library keeps. [message] is null for others, such as dates. [read]: the other person has read up to here. */
    private class Row(val message: Message?, val read: Boolean)
    private val rows = mutableListOf<Row>()
    private val shown = MutableStateFlow<List<Message>>(emptyList())
    val messages: StateFlow<List<Message>> = shown
    private lateinit var timeline: Timeline
    private lateinit var listening: TaskHandle
    private lateinit var retrying: Job
    private lateinit var arriving: Job

    internal suspend fun start() {
        timeline = room.timeline()
        listening = timeline.addListener(object : TimelineListener {
            override fun onUpdate(diff: List<TimelineDiff>) = synchronized(rows) {
                diff.forEach(::apply)
                show()
            }
        })
        arriving = account.scope.launch { account.chats.delivered.map { it[id] }.distinctUntilChanged().collect { synchronized(rows) { show() } } }
        retrying = account.scope.launch { retry() }
    }

    private fun show() {
        val delivered = account.chats.delivered.value[id] ?: 0
        var read = false
        shown.value = rows.asReversed().mapNotNull { row ->
            read = read || row.read
            row.message?.let { m -> if (!m.mine || m.sending != Sending.SENT || m.id == null) m else m.with(if (read) Sending.READ else if (m.sentAt <= delivered) Sending.DELIVERED else Sending.SENT) }
        }.asReversed()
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

    /** Tries again to send a message that failed. The server recognises it, so it cannot arrive twice. */
    suspend fun retry(m: Message) { room.enableSendQueue(true); m.source.getSendHandle()?.tryResend() }
    /** Removes a message that was not sent. Returns false if it was sent after all. */
    suspend fun cancel(m: Message): Boolean = m.source.getSendHandle()?.abort() ?: false

    /** Everything here has been seen. */
    suspend fun markRead() = timeline.markAsRead(ReceiptType.READ)

    suspend fun photo(m: Message): ByteArray = account.client.getMediaContent(m.photo!!, null)

    /** Loads older messages. Returns true when the beginning of the chat has been reached. */
    suspend fun loadOlder(count: Int = 50): Boolean = timeline.paginateBackwards(count.toUShort())

    fun close() { retrying.cancel(); arriving.cancel(); listening.cancel(); timeline.close() }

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

    private fun read(item: TimelineItem): Row = item.asEvent()?.let { e -> Row(message(item.uniqueId().id, e), e.readReceipts.keys.any { it != account.userId }) } ?: Row(null, false)

    private fun message(key: String, e: EventTimelineItem): Message? {
        val content = e.content as? TimelineItemContent.MsgLike ?: return null
        val sending = when (e.localSendState) {
            is EventSendState.NotSentYet -> Sending.WAITING
            // After a failed connection, sending goes on by itself.
            is EventSendState.SendingFailed -> if ((e.localSendState as EventSendState.SendingFailed).isRecoverable) Sending.WAITING else Sending.FAILED
            else -> Sending.SENT
        }
        val id = (e.eventOrTransactionId as? EventOrTransactionId.EventId)?.eventId
        fun make(text: String?, photo: MediaSource? = null, waitsFor: String? = null) = Message(key, id, e.sender, e.isOwn, e.timestamp.toLong(), text, sending, photo, waitsFor, e.lazyProvider, describe(content).first)
        return when (val kind = content.content.kind) {
            is MsgLikeKind.Message -> make(kind.content.body, (kind.content.msgType as? MessageType.Image)?.content?.source)
            is MsgLikeKind.UnableToDecrypt -> make(null, waitsFor = (kind.msg as? EncryptedMessage.MegolmV1AesSha2)?.sessionId)
            else -> null
        }
    }
}
