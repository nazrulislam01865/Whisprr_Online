# PT-02 result: QR linking and full history

**Library part: passed, with one library fault to fix before launch.** 26 December 2026 · [Test code](../../prototypes/pt-02-qr-linking/README.md) · [Full output](pt-02-output.txt)

A browser linked by QR code, loaded 50,000 encrypted messages in about a minute, and kept working with the phone off. No custom linking step is needed.

Testing also found a fault in the official library that can make the first message of a chat permanently unreadable. It is separate from linking, but affects the product.

**PT-02 is not finished.** A command-line program stood in for the Android app. Camera scanning and the screen lock need a real phone.

## Results

All scenarios gave the same results in two full runs from empty databases. The saved output is from the second run.

| # | Scenario | Result |
|---|---|---|
| 1 | Browser shows a QR code and the phone scans it | Pass: signed in and signed by its owner, with no SMS code and no taps on the approval pages |
| 2 | Same, for someone who skipped recovery | Pass: old messages load too, thanks to D-25 |
| 3 | Expired, reused or declined code | Pass: refused. The browser shows a new code by itself, and that one works |
| 4 | Attacks on linking | Pass: an altered QR code, a copied approval address, a reused ticket, a ticket used for another code, and approval by a linked browser were all refused |
| 5 | What the server sees while linking | Pass: no keys in its databases or logs |
| 6 | Full history: 50,000 messages in 20 chats | Pass: every message arrived and matched what was sent |
| 7 | New messages during loading | Pass both ways |
| 8 | Connection lost and page reloaded midway | Pass: continued where it stopped, with nothing missing or repeated |
| 9 | Phone off | Pass, including a new chat with new keys. The phone caught up on return |
| 10 | Browser limit, list and removal | Pass: a fifth browser was refused, and removed browsers cleared their saved data |
| 11 | Browser logs itself out | Pass: session ended and data cleared |
| 12 | A stranger opens many QR codes | Linking **stops for everyone**. A limit at the gateway fixed it |
| 13 | Two people write first at the same moment | **Fail:** a library fault, explained below |

### History measurements

Times are the slower of the two runs.

| Measure | Result | Target |
|---|---|---|
| Load 50,000 messages | 64 seconds | 5 minutes |
| Same, at 5 Mbit/s with 100 ms delay | 1 minute 56 seconds | 5 minutes |
| Downloaded | 45 MB | |
| Stored in the browser | 42 MB | |
| Peak memory of the page | About 700 MB | |
| First search | 2.1 seconds | None on the web at launch |
| Later searches | Under 0.02 seconds | None on the web at launch |

Everything ran on one 4-core machine. A low-cost computer will be slower.

## The library fault

If two people start writing to each other at about the same moment, and one has a poor connection, that person can lose the first message for good. Neither their phone nor any linked browser can open it.

- **Cause:** the sender's app sends the message key twice, the second time without access to the first message. When both copies arrive together, the library keeps the second and discards the better one.
- **How often:** it appeared by chance in 5 of 11 trial runs that opened 20 busy chats at once. Scenario 13 now causes it every time.
- **Affected:** the newest published version of the Rust library (0.21.0), which the Android package is built on. The web library shares this code, but was not tested for it.
- **Fix:** a change of a few lines in a private copy corrected it in 3 of 3 runs. That is a trial, not a reviewed fix, and is not in this repository.
- **Next:** a [report for the library's developers](library-fault-report.md) is ready to post.

## What we learned

1. **Approval needs help from our service.** The phone's browser is not signed in to the login server, so linking would need another SMS code. A one-time ticket from the Whisprr service solved this. It works for one account and one code, for one minute.
2. **The QR service is fragile.** It holds about 100 to 200 open codes for all users, cannot be configured, and drops the oldest. It is also marked experimental, and the web library supports only its older version.
3. **A stranger who interferes can delay linking, not take it over.** The two-digit check on both screens showed that phone and browser still shared the same secret.
4. **Message search on the web looks possible.** It is not planned for launch (L-10). Reading all messages from browser storage takes up to 2 seconds, but searching them in memory is almost instant.
5. **People could hit a limit on new chats.** The server allows about 10 at once, then one a minute. This is a third limit, beside the two in CR-17.
6. **One server process may not be enough.** It accepted 35 to 41 messages a second here, using a full processor core. The PT-06 target is 28, so the product will probably need several processes.
7. **Loading uses a lot of memory.** The peak of about 700 MB could be a problem on a computer with little memory. The product should load smaller parts at a time, and be tested on a low-cost computer.

## Design changes

The owner accepted these on 2026-12-26 (D-27), and the architecture has been updated.

| ID | Affects | Change |
|---|---|---|
| CR-19 | ADR-02, [key flows](../04-system-architecture/key-flows.md#link-a-browser), [security](../04-system-architecture/security-and-privacy.md) | The Whisprr service gives a signed-in phone a one-time ticket to approve one browser code. It enforces the four-browser limit at the same step. This adds a third custom login page, for approval |
| CR-20 | [Operations](../04-system-architecture/operations.md) | Limit how many QR codes one network address can open. Many mobile users share an address, so the number needs care |
| CR-21 | Launch, release testing | Report the library fault to its developers. Do not launch without a fixed version, and keep scenario 13 as a release test |
| CR-22 | CR-17, [operations](../04-system-architecture/operations.md) | Also raise the limit on new chats |

## Limits

- **Not tested:** Kotlin, camera, screen lock, real networks, TLS, other browsers, photos in history, or unlinking after 30 days unused.
- The history had text messages only and was written in one session, so it has fewer keys than years of real use would.
- Search was a simple word match.
- The stand-in service is not production code, and this is not a security review.

## Next step

Continue with PT-03 (recovery on a new phone).
