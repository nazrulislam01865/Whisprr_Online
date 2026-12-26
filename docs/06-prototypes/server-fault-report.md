# Server fault report: ready to post

**Status:** not posted. Posting it publicly is an [owner action](../05-development-roadmap/risks-and-decisions.md#actions-for-the-owner). It contains no private information. Found in [PT-03](pt-03-recovery.md) on 26 December 2026.

Before posting, check the Synapse issue list for an existing report, and retest with the newest version.

---

**Title:** Dehydrated device (MSC3814) is announced before its keys are stored, so some contacts never use it

**Version:** Synapse 1.167.1, PostgreSQL 17, one process, `msc3814_enabled: true`. Clients use matrix-sdk 0.21.0.

**What happens:** after a user uploads a dehydrated device, some contacts who are online never send room keys to it.

**Likely cause:** `DeviceHandler.store_dehydrated_device` first calls `check_device_registered`, which stores the device and calls `notify_device_update`. Only afterwards does it call `store.store_dehydrated_device`, which stores the device keys. A client that reacts at once queries the user's devices before the keys exist, and gets no keys for the new device. No second update follows, so the client does not ask again.

**To reproduce:**

1. Ten users each share an encrypted room with user A. All are syncing.
2. A uploads a dehydrated device with its keys in the same request.
3. Wait two seconds, then have each user send a message with a new room key.
4. Count how many send the key to the dehydrated device.

**Expected:** all 10. **Actual:** between 4 and 9, varying by run.

**Workaround:** A renames any of their own devices after the upload. This causes another device update, and all 10 contacts then send keys.

**Possible fix:** send the device update after the keys have been stored.
