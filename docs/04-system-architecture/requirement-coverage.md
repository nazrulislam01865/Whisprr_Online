# Requirement coverage

This shows where the architecture meets each [functional](../02-requirements/functional-requirements.md) and [quality](../02-requirements/quality-requirements.md) requirement. "Prototype" marks parts that must be proven first.

## Functional requirements

| Requirements | Main components | Described in | Prototype |
|---|---|---|---|
| FR-ACC-01 to FR-ACC-05 | Identity, Directory, authentication service | [Sign up](key-flows.md#sign-up-or-sign-in-on-android) | PT-04 |
| FR-ACC-06 | Directory | [API](data-and-interfaces.md#whisprr-service-api) | None |
| FR-ACC-07 to FR-ACC-09 | Android app, Identity | [Delete](key-flows.md#delete) | None |
| FR-ACC-10 to FR-ACC-13 | Identity, authentication service | [Sign up](key-flows.md#sign-up-or-sign-in-on-android) | PT-04 |
| FR-DEV-01 to FR-DEV-06 | Both apps, authentication service, Synapse | [Link a browser](key-flows.md#link-a-browser) | PT-02 |
| FR-DEV-07 | Synapse, both apps | [Shared approach](apps.md#shared-approach) | PT-02 |
| FR-DEV-08 to FR-DEV-11 | Devices, authentication service | [Link a browser](key-flows.md#link-a-browser) | PT-02 |
| FR-CHT-01 to FR-CHT-05 | Both apps | [Shared approach](apps.md#shared-approach) | None |
| FR-CHT-06 | Android app | [Android](apps.md#android) | None |
| FR-CHT-07 to FR-CHT-11 | Both apps, Synapse | [Delete](key-flows.md#delete), [Message formats](data-and-interfaces.md#message-formats) | None |
| FR-MSG-01 to FR-MSG-06 | Both apps, Synapse | [Send a message](key-flows.md#send-and-receive-a-message) | PT-01, PT-07 |
| FR-MSG-07 | Both apps | [Message formats](data-and-interfaces.md#message-formats) | PT-07 |
| FR-MSG-08 to FR-MSG-13 | Both apps, policy module | [Delete](key-flows.md#delete), [Message formats](data-and-interfaces.md#message-formats) | None |
| FR-MSG-14 | Presence | [The Whisprr service](system-overview.md#the-whisprr-service) | None |
| FR-MSG-15 to FR-MSG-16 | Both apps | [Keys](security-and-privacy.md#keys) | PT-01 |
| FR-ATT-01 to FR-ATT-05 | Both apps, Synapse, object storage | [Send an attachment](key-flows.md#send-an-attachment) | PT-01 |
| FR-ATT-06 to FR-ATT-10 | Both apps | [Send an attachment](key-flows.md#send-an-attachment) | None |
| FR-PPL-01 to FR-PPL-07 | Contacts, Directory | [Contact someone new](key-flows.md#contact-someone-new) | None |
| FR-GRP-01 to FR-GRP-10 | Synapse, policy module, both apps | [Add someone to a group](key-flows.md#add-someone-to-a-group) | PT-01 |
| FR-PRV-01 to FR-PRV-04 | Policy, Directory, Presence, both apps | [Data](data-and-interfaces.md#where-data-lives) | None |
| FR-PRV-05 to FR-PRV-06 | Policy, Contacts | [Block someone](key-flows.md#block-someone) | None |
| FR-PRV-07 to FR-PRV-10 | Safety, staff console | [Report a message](key-flows.md#report-a-message) | None |
| FR-PRV-11 | Public website | [Rules and compliance](../03-technical-research/rules-and-compliance.md#google-play) | None |
| FR-BAK-01 to FR-BAK-08 | Both apps, Synapse | [Recovery](key-flows.md#turn-on-recovery-and-recover) | PT-03 |
| FR-NOT-01 to FR-NOT-07 | Push gateway, both apps | [Android](apps.md#android) | PT-05 |
| FR-SET-01 to FR-SET-07 | Both apps, public website | [Shared approach](apps.md#shared-approach), [Web](apps.md#web) | None |
| FR-PER-01 to FR-PER-02 | Both apps | [Android](apps.md#android) | None |

FR-BAK-04 was withdrawn in Phase 3.

## Quality requirements

| Requirements | Described in |
|---|---|
| NFR-SEC-01 to NFR-SEC-10 | [Security and privacy](security-and-privacy.md) |
| NFR-PRI-01 to NFR-PRI-04 | [Security and privacy](security-and-privacy.md#limiting-what-the-server-learns), [Data](data-and-interfaces.md#where-data-lives) |
| NFR-PER-01 to NFR-PER-06 | [Testing](operations.md#testing), PT-02, PT-06 |
| NFR-REL-01 to NFR-REL-06 | [Reliability](operations.md#reliability) |
| NFR-CAP-01 to NFR-CAP-02 | [Capacity](operations.md#capacity) |
| NFR-ACC-01 to NFR-ACC-05 | [Apps](apps.md) |
| NFR-COM-01 to NFR-COM-04 | [Apps](apps.md), [Building and releasing](operations.md#building-and-releasing) |
| NFR-OPS-01 to NFR-OPS-04 | [Monitoring](operations.md#monitoring), [Reliability](operations.md#reliability) |

## Known shortfalls

| Requirement | Shortfall |
|---|---|
| NFR-SEC-03 | Taking one chat key does not expose earlier messages, but someone with both the recovery key and account access can read the full history. This comes with offering recovery |
| FR-DEV-09 | A removed browser that never reconnects cannot be told to clear its data |
| BR-09 | The two-way read receipt rule partly depends on the app, because the message server does not enforce it. The two-way last seen rule (BR-10) is enforced by the Whisprr service |
