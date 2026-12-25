# Encryption and sync

Source numbers (`S-`) refer to [Sources](sources.md).

## What must work together

| Need | Requirement |
|---|---|
| Encrypted one-to-one and group chats, up to 256 people | FR-MSG-03, FR-GRP-02 |
| Full history on a linked browser | FR-DEV-04 |
| Browser works while the phone is off | FR-DEV-06 |
| Recovery with a password after losing a phone | FR-BAK-05 |
| A proven library that runs on Android and in browsers | NFR-SEC-02 |

Encryption alone is well covered by libraries. Keeping history available across devices, without the server being able to read it, is the difficult part.

## Options

### A. Matrix

An open protocol for encrypted messaging, with server software and client libraries.

- Libraries for Android (`sdk-android` 2026.12.22) and the web (`matrix-js-sdk` 45.4.0, `matrix-sdk-crypto-wasm` 19.3.1) are published under Apache-2.0 and were updated in December 2026 (S-01, S-02, S-03).
- The encryption core, vodozemac, was independently audited in 2022 with no significant findings (S-04). That audit does not cover later changes.
- A researcher reported weaknesses in February 2026. Matrix disputed the severity (S-05). Version 0.10.0 now rejects the unsafe values at the centre of the report (S-04). Further low and medium severity fixes followed in 0.11.2.
- The server stores encrypted messages. An encrypted key backup, opened with a recovery key or passphrase, lets a new device read them (S-06).
- Reactions, chat membership and timing are visible to the server (S-07). The web library deliberately leaves reactions unencrypted (S-02).

### B. Custom service with MLS

MLS (RFC 9420) is an internet standard for group encryption. Whisprr Online would build its own server, sync, history and backup around it.

| Library | Licence | Android | Browser |
|---|---|---|---|
| OpenMLS 0.10.0 | MIT | Built but not tested by the project | Built but not tested by the project |
| Wire core-crypto 12.0.0 | GPL-3.0 | Package published | Package published |
| ts-mls 2.0.1 | MIT | No | Yes |

(S-08, S-09, S-10)

- MLS gives strong protection and efficient large groups, and a custom server could reveal less than Matrix.
- MLS does not provide message history or backup. Both would have to be designed, built and reviewed.
- The GPL licence of Wire's library would probably require the apps to be open source.

### C. Custom service with Signal's library

- libsignal is highly respected, but Signal states that use outside Signal is unsupported (S-11), and the licence is AGPL-3.0.
- The published JavaScript package loads native desktop code and contains no browser build (S-12). It would not run in a web page.
- This rules it out for a product that needs a web app.

## Comparison

Scores are the author's judgement: 3 is a good fit, 2 workable, 1 poor.

| Criterion | A. Matrix | B. MLS | C. Signal |
|---|---|---|---|
| Android and browser support | 3 | 2 | 1 |
| Full web history | 3 | 1 | 1 |
| Recovery after losing a phone | 3 | 1 | 1 |
| Limits what the server learns | 1 | 3 | 3 |
| Maturity in real use | 3 | 2 | 3 |
| Licence fit | 2 | 2 | 1 |
| Effort for a small team | 3 | 1 | 1 |
| **Total** | **18** | **12** | **11** |

The scores are not weighted. If hiding who talks to whom matters more than speed and cost, option B becomes the stronger choice.

## How the recommendation would work

### Linking a browser and loading history

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as Phone
  participant S as Server
  B->>S: Request a link code
  B->>B: Show QR code
  P->>B: Scan and open a secure channel
  P->>P: Ask the user to confirm
  P->>S: Approve the new device
  P->>B: Send keys, encrypted for this browser
  B->>S: Request encrypted messages
  S->>B: Encrypted history, newest first
  B->>B: Decrypt and display
```

The phone passes over keys, not messages. History then loads from the server, so the phone does not have to stay connected. This differs from Signal, which sends a compressed archive from the phone and includes only the last 45 days of media (S-13).

QR sign-in requires the Matrix Authentication Service. A fault that broke it was reported in version 1.14.0 in April 2026, and no confirmed fix was found (S-14). It must be tested early.

### Recovering on a new phone

1. The user verifies their number by SMS, and enters their PIN if they set one.
2. They enter their recovery password.
3. The app unlocks the backed-up keys and downloads the encrypted history.

The server never receives the recovery password. However, someone who steals the stored data could try to guess a weak password offline. WhatsApp limits guesses with special secure hardware (S-15), which is costly for a small service. Signal instead uses a random 64-character key (S-16).

**Recommendation:** generate a strong recovery key and help users store it safely, for example in a password manager. If a password is offered instead, require a strong one.

### Security limits to accept

- Because old messages can be recovered, anyone who obtains both the recovery key and access to the account can read the full history.
- Group encryption keys are reused for a limited number of messages before changing. Phase 4 should set how often.
- Web app code is delivered by the server, so a compromised server could deliver harmful code (R-06). This affects every encrypted web app, whichever option is chosen.

## Requirement fit

| Requirement | Matrix provides | Extra work |
|---|---|---|
| Encrypted text and attachments (FR-MSG-03) | Yes | None |
| Encrypted reactions (FR-MSG-03) | No | Encrypt the emoji in Whisprr Online's own message format |
| Delivered status (FR-MSG-04) | No. Only read receipts are standard; delivery receipts are a draft proposal (S-17) | Add a Whisprr Online delivery signal |
| Read receipts (FR-PRV-03) | Yes, including a private option (S-02) | Apply the two-way rule |
| Full web history (FR-DEV-04) | Yes | None beyond testing |
| New members cannot see earlier messages (FR-GRP-09) | Yes, as a chat setting | Fix the setting for all groups |
| Message requests (FR-PRV-06) | Partly, through invitations | Whisprr Online screens and rules |
| Phone login and usernames | No | Whisprr Online identity service |
| Last seen, photo and number privacy | Little | Whisprr Online service and server rules |
| Text search on Android (FR-CHT-06) | Partly | Local search index |
| Text search in the browser (FR-CHT-06) | Element offers it only on desktop (S-18) | Build a local index, or release later |

## Browser storage

Chrome allows a site to use up to 60% of the disk. Browsers may still clear stored data when space is low unless persistent storage is granted. Safari's rules have changed over time, and the current position was not confirmed (S-19).

With Matrix this risk is smaller: cleared messages can be downloaded again. The browser's keys are the critical part. If they are lost, the user must link the browser again.
