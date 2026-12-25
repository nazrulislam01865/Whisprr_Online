# Platform options

Source numbers (`S-`) refer to [Sources](sources.md).

## Android app

| Option | For | Against |
|---|---|---|
| **Kotlin and Jetpack Compose** | Official Matrix library for Kotlin (S-01); best access to notifications, secure key storage and the camera | Android only |
| React Native | Could share some code with the web app | Extra layer between the app and encryption library |
| Flutter | One codebase for Android and iOS | Same extra layer; no code shared with a React web app |
| Adapt the Element X app | Fastest route to a working app | AGPL licence: publish the source or buy a commercial licence (S-20); harder to match the designs |

**Recommendation:** Kotlin and Jetpack Compose, using the Apache-licensed library and no code from Element X. An iOS app can later use the same underlying Rust library.

New apps on Google Play must target Android 16 (S-21). For the oldest supported version, about 87% of Android use in Bangladesh is on Android 11 to 16 (S-22). Android 9 stays as the target until the prototypes show whether it is practical.

## Web app

| Option | For | Against |
|---|---|---|
| **TypeScript and React** | Works directly with the Matrix web library; large hiring pool | Offline storage and search need care |
| Adapt Element Web | Fastest start | Licence and design limits similar to Element X |
| Flutter Web | Shared code if Android used Flutter | Weaker fit for text-heavy, accessible web pages |

**Recommendation:** TypeScript and React.

## Message server

Synapse is the most established Matrix server. The current version is 1.167.1, offered under AGPL-3.0 or a commercial licence (S-23).

- Running it unmodified, with Whisprr Online features in separate services, keeps licence duties small. A lawyer should confirm this, especially for any plug-in modules.
- Element's sizing guide suggests about 10 processor cores and 8 GB of memory for Synapse, plus 4 cores and 16 GB for its database, for a closed service of 2,501 to 10,000 users (S-24).
- Other Matrix servers exist but were not assessed in depth.

## Whisprr Online services

A separate service handles what Matrix does not:

| Function | Notes |
|---|---|
| Phone login | Sends and checks SMS codes, then signs the user in through the Matrix Authentication Service, which supports external login providers (S-25) |
| Usernames and profiles | Applies the username rules and visibility settings |
| Contact matching | See below |
| Privacy and group rules | Who can add, contact or see whom |
| Reports and staff tools | Handles only what the reporter shares |

### Contact matching

Scrambling ("hashing") phone numbers gives little protection, because all possible numbers can be tried in milliseconds (S-26). Signal uses special secure hardware, which is heavy for a small service.

**Recommendation for launch:** send numbers over an encrypted connection, match them, and do not keep numbers that do not match. Limit how many each account can check. Explain this honestly in the app, and never describe hashing as making contacts anonymous.

## SMS codes

Estimates assume 20,000 messages: 10,000 sign-ups with two messages each.

| Option | Price per message | Cost for 20,000 | Notes |
|---|---|---|---|
| **Bangladeshi provider** | About BDT 0.30 to 0.60 | BDT 6,000 to 12,000 (about $50 to $100) | Quality varies; test delivery on every network |
| Twilio | $0.27 or $0.60; sources disagree | $5,300 to $11,900 | Easy to integrate, very expensive here |
| WhatsApp code | About $0.0037 at the local rate | About $74 | Needs a verified business; a competitor's app is required |

(S-27)

**Recommendation:** contract with two Bangladeshi providers behind one internal interface, so they can be switched. Test delivery on Grameenphone, Robi, Airtel, Banglalink and Teletalk before launch.

## Notifications

**Android:** Firebase Cloud Messaging. High-priority messages can wake a sleeping phone, but Google may downgrade them if they do not lead to a visible notification (S-29). The notification signal carries no message text. The app fetches and decrypts the message on the phone, or shows "New message".

**Web:** Web Push, using the same principle.

## Hosting

| Option | For | Against |
|---|---|---|
| **Cloud servers in Singapore** | Relatively near Bangladesh; wide choice | Data is held outside Bangladesh |
| Data centre in Bangladesh | Simplest answer if local storage is required | Fewer managed services; more to operate |
| Global provider such as AWS | Many managed services | Usually higher cost, especially for data transfer |

**Recommendation:** plan for Singapore, keep the system movable, and confirm after legal advice (Q-18). Response times from Bangladesh still need measuring.

## Cost estimate for the first year

Based on Phase 2 capacity assumptions: 10,000 registered users, 3,000 active each day and 120,000 messages a day. It also assumes that one message in ten has an attachment averaging 0.5 MB.

| Item | Estimate | Basis |
|---|---|---|
| Three dedicated cloud servers | About €525 a month | Three Hetzner CCX33 at €174.49 in Singapore (S-30) |
| Encrypted messages stored | About 90 GB after a year | 43.8 million messages at 2 KB |
| Attachments stored | About 2.2 TB after a year | 6 GB a day |
| Attachment storage | Rising to about $33 a month | $0.015 per GB a month (S-31) |
| SMS codes | About $50 to $100 in total | Local provider |
| Monitoring, backups, email and domain | $50 to $150 a month | Author's estimate |

**Running costs: roughly $650 to $900 a month**, before tax, staff, support and legal costs. Real use will probably build up gradually, so early months could cost less with smaller servers.

People will cost far more than hosting. Development, an independent security review, legal advice and missing design work are not included here.
