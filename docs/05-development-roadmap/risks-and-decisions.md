# Risks and decisions

## Main delivery risks

The full lists are in [Phase 2](../02-requirements/risks-and-questions.md#risks), [Phase 3](../03-technical-research/impact-and-prototypes.md#risks-updated) and [Phase 4](../04-system-architecture/decisions.md#risks-added).

| ID | Likelihood | Impact | Risk | Proposed response |
|---|---|---|---|---|
| R-21 | High | High | The schedule is wrong because it rests on judgement, not evidence | Revise at GT-2 and after each stage; show the owner early |
| R-22 | High | High | The needed Android, web and encryption skills are hard to find or depend on one person | The owner now works alone with Claude (D-32). Keep documents and automated tests complete enough for someone else to take over |
| R-23 | Medium | High | Legal answers arrive late or require a redesign | Accepted by the owner for development only (D-33). No real user before GT-2b |
| R-24 | Medium | High | The security review finds serious problems late | Have the design reviewed around Stage 3, before the full review |
| R-25 | Medium | Medium | Google Play delays or rejects the app | Check rules in Stage 0; use test tracks early |
| R-26 | Medium | High | Friends do not join together, so new users find nobody to talk to | Invite existing groups in the beta; make invitations easy |

## If time or money runs short

Cut in this order. Each step keeps the core promises of privacy, web access and recovery.

1. Accent colours, archive, forwarding, and files and links in the gallery (*Could*)
2. Light theme, sound and badge settings, web notifications
3. Voice messages and the shared gallery
4. Message text search, pinning and muting
5. Replies, last seen and changing phone number

After that, consider limiting web history to a recent period (R-01). This would change D-09, so the owner must decide.

**Do not cut** encryption, recovery, blocking, reporting, account deletion, the security review or restore testing.

## Actions for the owner

| ID | Action | Needed by | Blocks |
|---|---|---|---|
| Q-08 | Set the budget and target date. The team is decided (D-32) | GT-2b | The test server and SMS |
| Q-33 | How many hours a week can the owner give? | After the phone tests | A new time estimate |
| Q-27 | Choose a Bangladeshi lawyer (postponed, D-32) | GT-2b | Legal answers, so any real user |
| Q-34 | Should the public repository become private? | Now | Nothing, but code already read by others cannot be taken back |
| Q-35 | May one-to-one chats let a new person read the first message after accepting it ([CR-28](../04-system-architecture/decisions.md#requirement-changes))? | Before one-to-one chat is built | First messages to new people are never readable |
| Q-14 | Choose a designer, and find editable design files | Stage 0 | Stage 2 screens |
| Q-29 | Choose the internet domain | Stage 0 | Public accounts and the first real user |
| Q-18 | Name the legal operator and confirm where data is held | GT-2b | Any real user |
| Q-22 | Set the minimum age with the lawyer | GT-2b | Any real user |
| Q-17 | Confirm launching without iPhone users (assumed, AS-16) | GT-2 | None if unchanged |
| Q-21 | Confirm that recovery can be skipped (assumed, AS-10) | Stage 3 | Recovery design |
| Q-15 | Decide on a logo | Stage 5 | Store listing |
| Q-19 | Name safety reviewers and a response time | Stage 5 | Beta |
| Q-30 | May the small policy module be published as open source? | Stage 2 | Its licence |
| Q-32 | Must the custom login pages also be published as open source? | Stage 2 | Their licence |
| CR-21 | Post the [library fault report](../06-prototypes/library-fault-report.md) to its developers | Stage 1 | Launch, until a fixed version exists |
| CR-27 | Post the [server fault report](../06-prototypes/server-fault-report.md) to Synapse's developers | Stage 1 | Nothing, because our app works around it |

**About Q-30 and Q-32:** the module runs inside Synapse, which uses the AGPL licence, so it may have to follow the same terms. The safest plan is to keep the module small, put no secrets in it and publish it. The same applies to the three login pages, which run inside the authentication service. The lawyer should confirm this. The apps and Whisprr service are separate programs, which the lawyer should also confirm.

## Starting development

Once this phase is approved:

1. Merge the planning documents into `main` through a pull request, if the owner agrees.
2. Complete Stage 0 and hold GT-1.
3. Begin PT-04 on a new branch, with a written result at the end.

Application code starts only when the owner gives a separate go-ahead. **The owner gave it on 2026-12-26 (D-33).**
