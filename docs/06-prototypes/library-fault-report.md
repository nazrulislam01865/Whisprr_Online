# Report for the library developers

**Not posted yet.** The owner decides whether and when to post it. Before posting:

1. Search the [Matrix Rust SDK issues](https://github.com/matrix-org/matrix-rust-sdk/issues) for an existing report. This has not been done.
2. If none exists, open a new issue with the text below. It does not mention this project.
3. Record the issue's address here.

The developers may treat lost messages as a normal bug, not a security problem. Nothing in our tests exposed message content.

---

**Title:** Room key received twice in one sync: the later, worse copy replaces the better one

**Version:** `matrix-sdk-crypto` 0.21.0, with the SQLite store

**What happens**

If two `m.room_key` messages for the same Megolm session arrive in one sync response, the session from the second message is stored, even when its first known index is higher. Messages before that index can then never be decrypted. The backup receives the worse copy too.

**How to repeat it**

1. Alice and Bob share an encrypted room, with no Olm session between them yet.
2. Alice stops syncing.
3. Bob sends message 0. This creates an Olm session and shares the room key at index 0.
4. Alice, still not syncing, sends a message. She claims one of Bob's one-time keys and creates a second Olm session.
5. Bob syncs. The new Olm session raises `olm_wedging_index` for Alice's device.
6. Bob sends message 1. The same room key is shared again, now at index 1.
7. Alice syncs again and receives both room keys in one response.

**Expected:** Alice can decrypt messages 0 and 1.

**Actual:** Alice can decrypt only message 1. For message 0, the log says: `The message was encrypted using an unknown message index, first known index 1, index of the message 0`.

When testing against Synapse, use a different sync timeout in step 7. Otherwise its sync response cache can return the first key alone, which hides the problem.

**Likely cause**

`Store::merge_received_group_session` compares the new session only with the one in the store. During one sync, received sessions are collected in `Changes::inbound_group_sessions` and saved at the end. The second session is therefore not compared with the first. Both are logged as "Received a new megolm room key", and the last one saved wins.

**Possible fix**

Before adding a session in `receive_to_device_event`, look for one with the same room and session ID in `changes.inbound_group_sessions`, and keep the better one. A quick trial that compared only the ratchet index solved the problem in 3 of 3 runs, against 0 of 6 without it. A complete fix should also compare the sender's trust level, as `merge_received_group_session` does.

---

# Second report

**Not posted yet.** The same three steps apply. Found on 2026-12-26 with the Android app, not by the prototypes.

**Title:** Rehydrating a dehydrated device overwrites better room keys already in the store

**Version:** seen with the Kotlin package `sdk-android` 2026.12.22. The cause was read in the source of `matrix-sdk-crypto` 0.21.0, which is older.

**What happens**

If the store already holds a Megolm session from the key backup, and the dehydrated device received the same session at a later index, rehydrating replaces the better session with the worse one. Messages before that index can then not be decrypted.

**How to repeat it**

1. Alice has a key backup and a dehydrated device. Bob shares a room key with her at index 0, and it is backed up.
2. Alice's only device signs out. Bob keeps using the same Megolm session and shares it with the dehydrated device at index 10.
3. Alice signs in on a new device, restores the backup, and then rehydrates the dehydrated device.

**Expected:** Alice can decrypt every message.

**Actual:** messages 0 to 9 fail with `unknown message index, first known index 10, index of the message 0`.

**Likely cause:** `RehydratedDevice::receive_events` saves the received sessions with `save_inbound_group_sessions`, without calling `merge_received_group_session` first.

**Workaround:** rehydrate first, and import the backup afterwards. Importing keeps the better session.
