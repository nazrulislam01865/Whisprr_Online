# Risks, assumptions and questions

## Risks

| ID | Likelihood | Impact | Risk | Proposed response |
|---|---|---|---|---|
| R-01 | High | High | Encryption, full web history and recovery together make the first release large, and could delay launch | Prove all three with early prototypes. If time runs short, limit web history to a recent period |
| R-02 | Medium | High | An encryption mistake exposes messages or makes them unreadable | Use a proven library and an independent review; never design a new protocol |
| R-03 | High | High | Users lose their recovery key and permanently lose messages | Help them save it, check that they have, and remind them from time to time |
| R-04 | High | Medium | People without an Android phone, such as iPhone users, cannot join, which weakens groups | Accept for launch, or bring forward another way to join (Q-17) |
| R-05 | Medium | Medium | Browsers may limit storage or delete local data | History can be loaded again from the server; test in the prototypes |
| R-06 | Medium | High | Web app code comes from the server, so a compromised server could deliver code that reads messages | Strict release controls, integrity checks and honest wording about web security |
| R-07 | Medium | High | Someone takes over a phone number and registers as its owner | Optional PIN, security code notices and rate limits |
| R-08 | Medium | Medium | SMS codes fail to arrive, cost too much or attract fraud | Compare local providers; add limits, alerts and a second provider |
| R-09 | Medium | High | Private messages are used for abuse that staff cannot see | Reporting, blocking, message requests and trained reviewers |
| R-10 | Medium | High | Legal duties on encryption, user data or content conflict with the design | Get qualified legal advice before Phase 4 is approved |
| R-11 | High | Medium | Missing designs delay development | Agree who designs them and complete them in priority order |
| R-12 | Medium | Medium | Android battery restrictions delay notifications | Test on phones popular in Bangladesh |
| R-13 | Medium | Medium | Phone numbers are easy to guess, so contact matching can leak who uses the app | Rate limits and a privacy-preserving method chosen in Phase 3 |

## Assumptions

These stand unless the owner changes them.

| ID | Assumption | Related |
|---|---|---|
| AS-01 | Fewer than 10,000 registered users in the first year, with a path to 100,000 | Q-08 |
| AS-02 | Every user has a username, and choosing one is part of sign-up | Q-06 |
| AS-03 | Groups hold up to 256 people, as the designs state | Q-09 |
| AS-04 | The dark theme is essential; light and system themes are *Should*; accents are *Could* | Q-10 |
| AS-05 | The interface launches in English, with full support for Bangla text | Q-11 |
| AS-06 | Photos and files up to 25 MB are allowed. A video can be sent as a file, without in-app playback | Q-12 |
| AS-07 | Voice messages are in the first release, up to 5 minutes, as *Should* | Q-12 |
| AS-08 | Encrypted messages stay on the server until deleted (D-15). Reported messages are held for 180 days after closing, and security records for 12 months | Q-13 |
| AS-09 | Deleted accounts are removed from the server within 30 days | Q-13 |
| AS-10 | Recovery is offered during setup but can be skipped. It covers attachments as well as text | Q-21 |
| AS-11 | One phone and up to four linked browsers per account; unused browsers are unlinked after 30 days | Q-04 |
| AS-12 | The web app is for computers and tablets, not phone browsers | None |
| AS-13 | The performance, reliability and compatibility targets are acceptable starting points | None |
| AS-14 | "Explore the demo" is removed | Q-16 |
| AS-15 | Limits for SMS codes, usernames, names, message length and deleting for everyone are as set in Rules and data | None |
| AS-16 | Launching without iPhone users is acceptable | Q-17 |
| AS-17 | A prototype stage comes before full development | Q-25 |

## Phase 1 questions

| ID | Outcome |
|---|---|
| Q-01 | Answered: no calls in the first release (D-06) |
| Q-02 | Answered: end-to-end encryption from launch (D-07) |
| Q-03 | Answered: scan a QR code (D-08) |
| Q-04 | Answered: full history on linked browsers (D-09); device limit assumed (AS-11) |
| Q-05 | Answered: Bangladesh first, then others (D-12) |
| Q-06 | Answered: usernames are used (D-11); required at sign-up is assumed (AS-02) |
| Q-07 | Answered: contact matching is optional (D-11) |
| Q-08 | Partly open: user numbers assumed (AS-01); budget and target date still needed |
| Q-09 | Assumed (AS-03); group call size no longer applies |
| Q-10 | Assumed (AS-04) |
| Q-11 | Assumed (AS-05) |
| Q-12 | Assumed (AS-06, AS-07) |
| Q-13 | Assumed (AS-08, AS-09) |
| Q-14 | Open |
| Q-15 | Open |
| Q-16 | Assumed (AS-14) |

## Questions still open

Q-20 was settled in Phase 3: recovery covers attachments. Later questions are listed in [Phase 3](../03-technical-research/impact-and-prototypes.md#new-questions).

| ID | Priority | Question | Needed by |
|---|---|---|---|
| Q-08 | High | What are the budget and target launch date? | Phase 3 |
| Q-17 | High | Is it acceptable that people without an Android phone cannot join at launch? | Phase 3 |
| Q-18 | High | Who legally operates Whisprr Online, and must data stay in a particular country? | Phase 4 |
| Q-19 | High | Who will review abuse reports, and how quickly? | Phase 4 |
| Q-21 | Medium | May users skip backup, or must everyone set one up? | Phase 4 |
| Q-22 | Medium | What is the minimum age to use the app? | Phase 4 |
| Q-14 | Medium | Who will design the missing screens, and are editable source files available? | Phase 5 |
| Q-15 | Low | Is a new logo planned, or does the chat-bubble icon stay? | Phase 5 |
