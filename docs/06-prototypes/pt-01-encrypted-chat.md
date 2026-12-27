# PT-01 result: Encrypted chat

**Library part: passed.** 26 December 2026 · [Test code](../../prototypes/pt-01-encrypted-chat/README.md) · [Full output](pt-01-output.txt)

The encryption library used by Android and the web library exchanged messages and photos both ways. This includes a group of 256 where people joined and left. The rule to stop and reconsider Matrix does not apply.

**PT-01 is not finished.** A command-line program stood in for the Android app. It uses the library beneath the official Kotlin package, but not Kotlin or Android themselves.

## Results

All scenarios gave the same results in two full runs from empty databases. The saved output is from the second run.

| # | Scenario | Result |
|---|---|---|
| 1 | One-to-one chat in English, Bangla and emoji | Pass both ways |
| 2 | What the server holds | Pass: no message text in its database or logs. A deliberately unencrypted message was found, so the search works |
| 3 | A 3 MB photo-sized file | Pass both ways; the stored copy is unreadable |
| 4 | 30 messages sent while a person was offline | Pass: each arrived once, in order, on phone and browser |
| 5 | One person with a phone and a browser | Pass: both show everything, including their own messages |
| 6 | Someone joins a group | Pass: they read new messages but not earlier ones |
| 7 | Someone is removed or leaves | Pass: they get nothing later, and a copied message cannot be opened. The key changes |
| 8 | The server secretly adds a device to an account | Pass: it receives no keys, and messages it sends are not shown |
| 9 | Group of 256 | Pass: every person read every message |
| 10 | Unknown app registers with the login server | Pass: refused, which confirms CR-14 |

### Group of 256

Times are the slower of the two runs.

| Measure | From native | From browser |
|---|---|---|
| First message: read by everyone within | 4.0 s | 4.8 s |
| Next message | 2.0 s | 2.0 s |
| Data sent for the first message | Not measured | About 620 KB |
| Data sent for the next message | Not measured | About 2 KB |

The first message costs more because it carries a new key for every device. This happens again after someone leaves, or after 100 messages or 7 days. Everything ran on one 4-core machine, so these times leave out real mobile networks. PT-06 tests capacity.

## What we learned

1. **The group history setting is essential.** With Matrix's usual setting, the apps gave a newcomer the keys to earlier messages, and the newcomer read them. Setting history to `joined` stopped this. A group admin must not be able to change it back.
2. **The safe device rule is not the library's default.** With the default, the secretly added device could read messages. Both apps must turn on the stricter rule (ADR-10).
3. **The server's normal limits are too low for chat.** It allows about 10 quick messages, then one every 5 seconds, and 10 invitations, then one every 3 seconds. The tests raised both.
4. **Filling a large group is heavy work.** With everyone online, 254 people joining took about 6 minutes. Each arrival makes every other app check the member's devices, which added up to about 61,000 server requests in a trial run.
5. **The web app is a sizeable download.** The libraries alone are about 2.1 MB compressed. They worked under strict page rules, with one exception that lets the page run the encryption module (`wasm-unsafe-eval`).
6. **Linking a browser needs the right order.** It must fetch the account's public keys before importing the private ones.

## Design changes

The owner accepted these on 2026-12-26 (D-24), and the architecture has been updated.

| ID | Affects | Change |
|---|---|---|
| CR-15 | FR-GRP-09, [key flows](../04-system-architecture/key-flows.md) | Create every chat with history set to `joined`. The policy module refuses any later change to the history or encryption settings |
| CR-16 | ADR-10 | Both apps send only to signed devices, and hide messages from unsigned ones. An automated test checks this in every release |
| CR-17 | [Operations](../04-system-architecture/operations.md) | Raise the server's message and invitation limits to suit chat, and add people to large groups in batches |

The lock in CR-15 was built and tested later, in `services/policy/`. One-to-one chats now use `invited` (CR-28).

## Limits

- **Not tested:** Kotlin, Android storage, background limits, real networks, TLS, or many busy groups at once.
- The browser was linked with a recovery key. [PT-02](pt-02-qr-linking.md) tests QR linking.
- Both apps used Matrix's older sync method. The official Android package uses a newer one, which the real-phone test must cover.
- Most of the 256 members used accounts made by an admin tool, held keys in memory and shared one program.
- A message sent at the same moment as a removal may still reach the person removed.
- This is not a security review.

## Next step

[PT-02](pt-02-qr-linking.md) (QR linking and full history) followed. The Android parts of PT-01 to PT-04 need a computer with Android Studio.
