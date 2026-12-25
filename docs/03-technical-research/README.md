# Phase 3: Technical research

**Status:** approved by the owner on 2026-12-25, including the Matrix direction

This phase compares ways to build what [Phase 2](../02-requirements/README.md) requires, starting with the hardest parts: encryption, full web history and backup. It recommends a direction. Phase 4 will turn an approved direction into a detailed architecture.

## Recommendation

Build Whisprr Online on **Matrix**, an open messaging protocol with existing encryption libraries for Android and the web. Run it as a private service that does not connect to other Matrix servers, with Whisprr Online's own apps and design on top.

The main reason is that Matrix keeps encrypted messages on the server and lets a user's devices unlock them with a recovery key. That covers full web history and recovery after losing a phone with one existing mechanism. The alternatives would require building both.

| Area | Recommendation | Confidence |
|---|---|---|
| Encryption and sync | Matrix, with its published Rust and JavaScript libraries | Medium: must pass the prototypes |
| Message server | Synapse, unmodified, not connected to other servers | Medium |
| Android app | Kotlin with Jetpack Compose | High |
| Web app | TypeScript with React | High |
| Whisprr Online services | A separate service for phone login, usernames, contacts, privacy rules and reports | High |
| SMS codes | A Bangladeshi SMS provider, with a second as fallback | High on cost, medium on reliability |
| Notifications | Firebase Cloud Messaging on Android, Web Push in browsers, without message text | High |
| Hosting | Singapore region, with encrypted attachments in object storage | Medium: depends on legal advice |

## The main trade-offs

1. **The server cannot read messages, but it learns a lot about them.** With Matrix, it can see who is in each chat, when they send messages, group names and reactions. Message text and attachments stay hidden.
2. **Encrypted messages stay on the server** so that history and recovery work, instead of being removed after 30 days as Phase 2 assumed.
3. **Some features need custom work:** phone login, usernames, delivered status, private reactions, privacy settings and web message search.

If the first trade-off is unacceptable, the fallback is a custom service using the MLS encryption standard. It could reveal less, but would take considerably more work and specialist skill.

## Documents

| Document | Contents |
|---|---|
| [Encryption and sync](encryption-and-sync.md) | Options compared, and how the recommendation works |
| [Platform options](platform-options.md) | Apps, server, SMS, notifications, hosting and costs |
| [Rules and compliance](rules-and-compliance.md) | Bangladeshi law and Google Play policies |
| [Impact and prototypes](impact-and-prototypes.md) | Proposed requirement changes, prototype tests and new questions |
| [Sources](sources.md) | Evidence, and how directly each item was checked |

## How reliable is this research?

Library facts were read directly from the published packages on 25 December 2026. Most other facts come from **search summaries**: the original web pages could not be opened from the research environment. Sources are graded in [Sources](sources.md). Prices, legal points and store policies must be checked against the original pages before anyone relies on them.

No software was built or tested in this phase.

## Decisions requested

Q-23 and Q-24 were accepted on approval. Q-25 and Q-17 were not answered directly, so the recommended answers stand as assumptions (AS-16, AS-17).

| ID | Decision | Recommended answer |
|---|---|---|
| Q-23 | Accept Matrix as the direction, including what the server can see? | Yes, subject to the prototypes |
| Q-24 | Accept keeping encrypted messages on the server until they are deleted? | Yes |
| Q-25 | Approve a short prototype stage before full development? | Yes |
| Q-17 | Launch without iPhone users? | Yes. About 9% of mobile use in Bangladesh is on iPhones (S-28) |

Budget and target date (Q-08) are still needed to plan Phase 5.
