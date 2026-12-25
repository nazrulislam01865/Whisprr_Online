# Quality requirements

How well the product must work. All are *Must* unless marked otherwise. Numeric targets are **proposed** (AS-13); Phase 3 should confirm they are realistic, and the owner should confirm they are right.

## Security

| ID | Requirement | How it is checked |
|---|---|---|
| NFR-SEC-01 | Message content can be read only on devices belonging to people in the chat. The server never holds keys that could decrypt it. | Independent security review; server data inspection |
| NFR-SEC-02 | The app uses an established, publicly reviewed encryption protocol and library, not one designed for this project. | Phase 3 selection; security review |
| NFR-SEC-03 | Stealing one message key does not expose earlier messages, and security recovers after a temporary compromise. | Protocol analysis |
| NFR-SEC-04 | All network traffic is encrypted in transit. | Automated configuration tests |
| NFR-SEC-05 | Encryption keys on Android are protected by the system's secure storage. Message data on every device is encrypted at rest where the platform allows. | Code review; device tests |
| NFR-SEC-06 | The recovery password is never sent to the server in a form that reveals it, and offline guessing of a stolen backup is made very costly. | Security review |
| NFR-SEC-07 | Sign-in, SMS, username search and contact matching are rate-limited against guessing, bulk lookup and SMS fraud. | Abuse tests |
| NFR-SEC-08 | The web app is protected against injected scripts, because code running in the page could read messages. | Security headers; penetration test |
| NFR-SEC-09 | Staff access uses multi-factor sign-in, least privilege and an audit trail. | Access review |
| NFR-SEC-10 | An independent security review is completed before public launch, with no unresolved high-severity findings. | Review report |

## Privacy

| ID | Requirement | How it is checked |
|---|---|---|
| NFR-PRI-01 | Only data needed for a stated feature is collected, and each item has a purpose and retention period. | Data inventory review |
| NFR-PRI-02 | Statements in the interface match actual behaviour. | Release checklist |
| NFR-PRI-03 | Analytics and crash reports contain no message content, contacts or phone numbers. | Automated log checks |
| NFR-PRI-04 | Applicable Bangladeshi law and app store rules are reviewed by a qualified adviser before launch. | Written advice |

## Performance

Measured on a mid-range Android phone over a typical 4G connection.

| ID | Requirement | Target |
|---|---|---|
| NFR-PER-01 | Time from sending to delivery when both people are online | Under 2 seconds for 95% of messages |
| NFR-PER-02 | Time for a sent message to appear on the sender's screen | Under 0.1 seconds |
| NFR-PER-03 | Time to open the app to a usable Chats screen | Under 3 seconds |
| NFR-PER-04 | Time to open a chat with 10,000 messages | Under 1 second |
| NFR-PER-05 | Local search across 50,000 messages | Under 1 second (Should) |
| NFR-PER-06 | Full history transfer of 50,000 text messages to a browser, excluding attachments | Under 5 minutes on Wi-Fi |

## Reliability

| ID | Requirement | Target |
|---|---|---|
| NFR-REL-01 | Monthly availability of the messaging service | 99.5% |
| NFR-REL-02 | Accepted messages lost by the server before delivery, apart from those that expire | None in testing |
| NFR-REL-03 | Messages shown twice or in a different order on a user's devices | None in testing |
| NFR-REL-04 | After a serious failure, service restored | Within 4 hours |
| NFR-REL-05 | After a serious failure, account data lost | At most the last 15 minutes |
| NFR-REL-06 | Sessions without a crash | 99.5% |

## Capacity

User numbers are not known. These are planning assumptions (AS-01).

| Measure | First year | Growth path |
|---|---|---|
| Registered users | 10,000 | 100,000 |
| Daily active users (30%) | 3,000 | 30,000 |
| Messages a day (40 per active user) | 120,000 | 1,200,000 |
| Average messages a second | 1.4 | 14 |
| Peak messages a second (10 times average) | 14 | 140 |

| ID | Requirement |
|---|---|
| NFR-CAP-01 | The first-year load is supported with headroom, confirmed by a load test at twice the expected peak. |
| NFR-CAP-02 | The design can grow to the 100,000-user level by adding capacity, without replacing the core system or breaking installed apps. |

A message to a group must reach every member's devices, so delivery traffic will be many times higher than these figures. Phase 4 should model it.

## Accessibility and usability

| ID | Requirement | How it is checked |
|---|---|---|
| NFR-ACC-01 | The web app meets WCAG 2.2 level AA, and Android meets equivalent standards. | Automated and manual tests |
| NFR-ACC-02 | Main journeys can be completed with TalkBack on Android and by keyboard alone on the web. | Manual tests |
| NFR-ACC-03 | Text is at least 12px or 12sp and remains usable at 200% size. | Design review; device tests |
| NFR-ACC-04 | Touch targets on Android are at least 48 × 48dp. | Automated tests |
| NFR-ACC-05 | Field borders and control states have at least 3:1 contrast. | Design token tests |

## Compatibility

| ID | Requirement |
|---|---|
| NFR-COM-01 | Android 9 or later is supported (assumed; confirm against device use in Bangladesh). |
| NFR-COM-02 | The latest two versions of Chrome, Edge, Firefox and Safari are supported on computers and tablets. |
| NFR-COM-03 | The app remains usable on slow or unstable connections and does not repeat completed transfers. |
| NFR-COM-04 | Older app versions keep working for at least 6 months, or show a clear request to update (Should). |

## Operations

| ID | Requirement |
|---|---|
| NFR-OPS-01 | Failures in sign-in, delivery, backup and notifications raise an alert within 5 minutes. |
| NFR-OPS-02 | Account data is backed up, and restoring it is tested at least every 3 months. |
| NFR-OPS-03 | Important journeys have automated tests that run before every release. |
| NFR-OPS-04 | SMS spending has daily limits and alerts. |
