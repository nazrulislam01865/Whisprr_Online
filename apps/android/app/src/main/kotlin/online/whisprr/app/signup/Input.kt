package online.whisprr.app.signup

/** Reads digits in any script, so Bangla keyboards work too. */
fun digits(typed: String): String = typed.mapNotNull { Character.digit(it, 10).takeIf { d -> d >= 0 } }.joinToString("")

/** The part after +880. People also type or paste 01…, 8801… and +880 1…. */
fun localNumber(typed: String): String = digits(typed).removePrefix("00").let { if (it.length > 10) it.removePrefix("880") else it }.removePrefix("0").take(10)
fun isMobileNumber(local: String) = Regex("1[3-9]\\d{8}").matches(local)

fun username(typed: String): String = typed.trim().removePrefix("@").lowercase().take(30)
fun isUsername(name: String) = Regex("[a-z][a-z0-9_]{2,29}").matches(name)

const val MAX_NAME = 50
const val MAX_BIO = 160
