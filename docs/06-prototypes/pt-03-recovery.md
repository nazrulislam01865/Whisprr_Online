# PT-03 result: recovery on a new phone

**Library part: passed, with our own steps in several places. The stand-by device closes the one gap found, and is now part of the design.** 26 December 2026 · [Test code](../../prototypes/pt-03-recovery/README.md) · [Full output](pt-03-output.txt)

With the recovery key, or with a linked browser, messages and photos return on a new phone. Starting fresh works with one SMS code, and the old locked copy can be restored for 30 days.

**The gap:** messages that arrive between losing the phone and recovering can stay unreadable for good. A linked browser prevents this. So does a **stand-by device**, an experimental Matrix feature tested here, once a server fault is worked around.

**PT-03 is not finished.** A command-line program stood in for the Android app. Saving the key, the screens and app storage need a real phone.

## Results

All 120 checks gave the same results in two full runs from empty databases. The saved output is from the second run.

| # | Scenario | Result |
|---|---|---|
| 1 | New phone, correct recovery key | Pass: messages and a photo returned, the old phone was signed out, and the contact saw no security notice |
| 2 | Large history: 10,000 messages in 20 chats | Pass: every message returned and matched what was sent, in under 7 seconds |
| 3 | Wrong key, mistyped key, or recovery never set up | Pass: refused, stored data unchanged, and the correct key still worked |
| 4 | Recovery interrupted | Pass: app stopped four times midway and four times just after, then the connection cut. Nothing was missing afterwards |
| 5 | Replace the recovery key | Pass **with our own steps**. The library's function leaves the old key working |
| 6 | Turn recovery off | Pass: the old key opens nothing, and linked browsers keep the full history |
| 7 | Key lost, but a browser is linked | Pass: both screens showed the same three numbers, history returned, and a new key was made |
| 8 | Key and all devices lost | Pass: one SMS code, same account and chats, new messages work, and the contact's app reports a changed identity |
| 9 | Key found within 30 days | Pass: on day 29, old messages returned next to the new ones |
| 10 | After 30 days | Pass: the old copy was deleted and new messages were unaffected |
| 11 | Attacks on starting fresh | Pass: all refused. A thief who took over the number could not destroy the history |
| 12 | What the server sees | Pass: no recovery key, backup key or message text in databases or logs |
| 13 | Messages sent while there was no working phone | Recorded: some stay unreadable, as explained below |

With a stand-by device:

| # | Scenario | Result |
|---|---|---|
| 14 | Messages sent while the phone was lost | Pass: all readable after recovery. Without the device, they stayed locked |
| 15 | Messages sent between signing in and entering the key | Pass: readable. Without the device, locked |
| 16 | A second lost phone | Pass: a new stand-by device was made and worked again |
| 17 | 2,000 messages from 20 contacts while away | Pass: all readable, even after the app was stopped three times midway |
| 18 | Replace the key, turn recovery off, start fresh | Pass: the old key opens nothing, and turning off or starting fresh removes the device |
| 19 | Side effects | Pass: it survives the phone's sign-out, is signed by its owner, causes no security notice and is not listed as a browser. An unsigned replacement received no keys |
| 20 | What the server sees | Pass: none of its private keys |
| 21 | Every contact learns of it | Pass **with our own step**. The server alone misses some contacts |

The 30 days were simulated with a test clock.

## The gap: messages sent while there was no working phone

A sender's app locks each message for the devices that exist at that moment. With no working phone, there may be nobody to give the key to.

| Message sent | Recovery key only | Recovery key and a linked browser | Started fresh |
|---|---|---|---|
| After the phone was lost | **Lost**, unless the contact was still using a chat key that the old phone had saved | Readable | Lost |
| After signing in, before entering the key | **Lost** | Readable | Lost |
| At the moment recovery finished | Sometimes lost | Readable | Sometimes lost |
| Two seconds later | Readable | Readable | Readable |

Chat keys change after 100 messages, after a week, or when a device leaves. Someone who loses a phone for a few days, with no linked browser, should therefore expect gaps. The message is shown as received but cannot be opened.

## The stand-by device

This is a locked, sleeping device on the server. It collects message keys while no phone works, and the recovery key opens it. It closed the gap in every scenario, but only for people who turned recovery on.

| Point | What we found |
|---|---|
| **Server fault** | Synapse announces the device before storing its keys, and does not announce it again. Across all runs, only 4 to 9 of 10 contacts who were online used it. Renaming the user's own phone afterwards makes contacts look again, and then all 10 did |
| **Library hazard** | The library's ready-made "start" function replaces the device even if reading it failed, which would destroy the collected keys. Our steps make a new one only after the old one has been read |
| **Order of recovery** | Found later, with the Android app: if the backup is loaded before the device is read, a collected key can replace a better copy, and older messages stay locked. [Reading the device first](library-fault-report.md#second-report) solves it. The scenarios here did not cover this case |
| **Experimental** | The feature is marked experimental in Synapse and unstable in the library. An update could change or remove it |
| **Someone with only the SMS code** | They can replace or delete the device, so messages from that time may be lost. They cannot read anything, and an unsigned replacement gets no keys |
| **More for the recovery key to open** | Someone with the recovery key and account access could already read the full history. This adds messages sent while the phone was lost |

If the feature breaks or is removed, the product returns to today's situation: messages from the gap stay locked, and nothing else is affected.

## What we learned

1. **Do not use the library's "replace key" function alone.** Afterwards, the old key still opened all four stored secrets and the current key copy. Our steps change the backup key, delete everything the old key could open, and then store the new key.
2. **An old key still opens an old copy.** Someone holding both the old recovery key and a copy of the server's data from before the change can read history up to that time. They also get the identity keys, which replacing the recovery key does not change. No design can take back a stolen copy, but this makes a leaked key more serious than a lost one.
3. **The 30-day copy must be out of the phone's reach.** The library deletes the old copy at once, and a signed-in thief could do the same. The Whisprr service therefore sets a locked copy aside *before* the new phone is signed in. There is no request that deletes it early.
4. **Starting fresh needs no second SMS code.** The service permits it once, within 10 minutes of an SMS sign-in, and only on that phone. A linked browser or an older session is refused.
5. **Replacing or turning off the key must also clear the copies set aside.** Otherwise the old key would keep working on them for up to 30 days. Only a phone signed by the same identity can ask for this.
6. **Linked browsers receive a changed backup key by themselves.** This uses a library feature marked experimental.

## Design changes

The owner accepted these on 2026-12-26 (D-30, D-31), and the architecture has been updated.

| ID | Affects | Change |
|---|---|---|
| CR-24 | [Key flows](../04-system-architecture/key-flows.md#turn-on-recovery-and-recover), FR-BAK-07 and FR-BAK-08 | Use our own steps to replace the key or turn it off: change the backup key, delete everything the old key opens, and clear copies set aside. Keep the direct attack from scenario 5 as a release test |
| CR-25 | Whisprr service, [security](../04-system-architecture/security-and-privacy.md), data kept | The Whisprr service sets the locked copy aside before a new phone is signed in, deletes it after 30 days, and gives a one-time permission to start fresh |
| CR-26 | FR-BAK-05, recovery screens | Ask for the recovery key straight after the SMS code, and explain that messages sent in between may stay locked. Suggest linking a browser as a safeguard. Test the stand-by device before deciding whether to add it |
| CR-27 | FR-BAK-05, R-28, operations | Add the stand-by device for people who turn recovery on, using our own steps. Keep the warning and the linked-browser advice as a fallback. Put it behind a switch so it can be turned off, run scenarios 14 to 21 in every release, and [report the server fault](server-fault-report.md) to Synapse's developers |

For CR-25, the service needs brief access to the account's encrypted data at sign-in. It cannot read messages, but that access is powerful and should be part of the security review.

## Decision on Matrix

Scenarios 1 to 12 passed. The stand-by device does not affect this decision. Under the agreed rule, the library parts of PT-01 to PT-04 support staying with Matrix. The Android parts of all four stay open until checkpoint GT-2.

## Limits

- **Not tested:** Kotlin, Android storage and password managers, a real phone, slow networks, TLS, or recovery while other chats are busy.
- The large history held text only, was written in one session, and ran on one 4-core computer.
- The stand-in service keeps the copies in memory. The real one needs a database, a deletion job and monitoring.
- The stand-by device was tested for minutes, not weeks. Its weekly renewal, long absences and large groups were not tested.
- This is not a security review.
