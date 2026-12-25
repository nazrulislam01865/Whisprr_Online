# Work packages

Each package is finished when its user stories pass their [acceptance criteria](../02-requirements/user-stories.md) and it meets the [definition of done](quality-and-launch.md#definition-of-done). A user story spread over several packages passes fully only when the last one is complete.

## Stage 1: Prototypes

| ID | Package | Covers | Depends on |
|---|---|---|---|
| EP-01 | Prototypes | PT-01 to PT-07 | GT-1 |

## Stage 2: Sign-up and first chats

| ID | Package | Requirements | Stories | Depends on |
|---|---|---|---|---|
| EP-02 | Foundations: repository, automated checks, test systems, design tokens, permission handling, translatable text | FR-SET-01, FR-SET-05, FR-PER-01, FR-PER-02 | US-22 | GT-2 |
| EP-03 | Phone sign-up and profile | FR-ACC-01 to FR-ACC-06, FR-ACC-13, FR-SET-04 | US-01, US-03 | EP-02 |
| EP-04 | One-to-one messaging | FR-MSG-01, FR-MSG-03 to FR-MSG-06, FR-MSG-08, FR-MSG-13, FR-CHT-01, FR-CHT-02, FR-CHT-10, FR-SET-06 | US-07 | EP-03 |
| EP-05 | Android notifications | FR-NOT-01, FR-NOT-04, FR-NOT-06, FR-NOT-07 | US-21 | EP-04 |

## Stage 3: Web and recovery

| ID | Package | Requirements | Stories | Depends on |
|---|---|---|---|---|
| EP-06 | QR linking and device control | FR-DEV-01 to FR-DEV-03, FR-DEV-08 to FR-DEV-11 | US-04, US-06 | EP-03 |
| EP-07 | Web messaging and full history | FR-DEV-04 to FR-DEV-07, FR-SET-07 | US-05, US-07 | EP-04, EP-06 |
| EP-08 | Recovery and moving phones | FR-BAK-01 to FR-BAK-03, FR-BAK-05 to FR-BAK-08, FR-ACC-07, FR-ACC-10, FR-MSG-16 | US-02, US-20 | EP-04 |

## Stage 4: People, groups and media

| ID | Package | Requirements | Stories | Depends on |
|---|---|---|---|---|
| EP-09 | People and contacts | FR-PPL-01 to FR-PPL-07, FR-CHT-05 | US-13 | EP-03 |
| EP-10 | Groups | FR-GRP-01 to FR-GRP-10, FR-MSG-02, FR-PRV-04 | US-14, US-15 | EP-04, EP-09 |
| EP-11 | Photos and files | FR-ATT-01 to FR-ATT-05, FR-ATT-10 | US-09 | EP-04, EP-07 |
| EP-12 | Voice messages and shared gallery | FR-ATT-06 to FR-ATT-08 | US-10, US-15 | EP-10, EP-11 |

## Stage 5: Privacy, safety and settings

| ID | Package | Requirements | Stories | Depends on |
|---|---|---|---|---|
| EP-13 | Reactions, replies and deletion | FR-MSG-07, FR-MSG-09 to FR-MSG-11 | US-08 | EP-07, EP-11 |
| EP-14 | Finding and organising chats | FR-CHT-03, FR-CHT-04, FR-CHT-06 to FR-CHT-08, FR-CHT-11 | US-11, US-12 | EP-10 |
| EP-15 | Privacy, last seen and security codes | FR-PRV-01 to FR-PRV-03, FR-MSG-14, FR-MSG-15 | US-16, US-19 | EP-09 |
| EP-16 | Safety and staff console | FR-PRV-05 to FR-PRV-11 | US-17, US-18 | EP-09, EP-10 |
| EP-17 | Account deletion, number change and PIN | FR-ACC-08, FR-ACC-09, FR-ACC-11, FR-ACC-12 | US-03 | EP-08, EP-10 |
| EP-18 | Remaining notification and theme settings | FR-NOT-02, FR-NOT-03, FR-NOT-05, FR-SET-02 | US-21, US-22 | EP-05, EP-07, EP-13 |

Do EP-16 early in this stage. Launch cannot happen without it.

## Stages 6 and 7

| ID | Package | Covers | Depends on |
|---|---|---|---|
| EP-19 | Hardening and review | Final proof of all quality requirements, NFR-SEC-01 to NFR-OPS-04 | GT-3 |
| EP-20 | Beta and launch | Store listing, support, rollout and monitoring | GT-4 |

## If time allows

| ID | Package | Requirements | Depends on |
|---|---|---|---|
| EP-21 | Archive, forward, files and links in the gallery, accent colours | FR-CHT-09, FR-MSG-12, FR-ATT-09, FR-SET-03 | EP-12, EP-14 |

These are all *Could* requirements. They are not included in the estimates.

## Quality built in from the start

| When | Quality work |
|---|---|
| Stage 2 | Encryption in transit, secure key storage, log checks, secret scanning, SMS limits and alerts |
| Stage 3 | History loading speed, recovery failures, web content security policy |
| Stage 4 | Load test with large groups, limits on contact lookups |
| Stage 5 | Staff access controls, privacy checks on every screen |
| Every stage | Large text, screen readers, keyboard use, Bangla text and slow networks |

## Design work

Designs must be ready before the stage that uses them.

| Needed for | Screens |
|---|---|
| Stage 2 | Username setup, code errors, empty and offline states, notification permission |
| Stage 3 | QR linking on both sides, linked devices, wide web layouts, loading history, recovery setup and entry, security notice |
| Stage 4 | People tab, profiles, invitations, admin controls, media viewer, voice recording, wide web layouts |
| Stage 5 | Message requests, block and report, security codes, deletion, number change, PIN, light theme, staff console |
