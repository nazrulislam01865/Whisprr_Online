# Stages and gates

Stages 2 to 5 each end with a working version on the staging system and a demonstration to the owner.

## Stage 0: Prepare

**Goal:** remove the decisions that would stop work later.

- Appoint the legal operator and lawyer, and send the [legal questions](../03-technical-research/rules-and-compliance.md#questions-for-the-lawyer).
- Name the team, budget and project lead.
- Choose and register the internet domain.
- Open Google Play, Firebase, hosting and SMS accounts in the legal operator's name.
- Appoint a designer and start on sign-up, chat, linking and recovery screens.
- Decide how to merge the planning documents into `main`.

### GT-1: Start the prototypes?

- Engineers are named and the prototype budget is agreed.
- A lawyer has been engaged.
- Test phones and accounts are available.

## Stage 1: Prototypes

**Goal:** find out whether the architecture works, using throwaway code and invented data.

| Order | Prototype | Why then |
|---|---|---|
| 1 | PT-04 Phone login | Everything else needs an account; highest uncertainty (R-17) |
| 2 | PT-01 Encrypted chat | Base for the remaining tests |
| 3 | PT-02 Browser linking and history | Core promise |
| 4 | PT-03 Recovery | Core promise |
| 5 | PT-05 Notifications, PT-07 Custom features | Can run side by side |
| 6 | PT-06 Capacity | Needs delivered signals from PT-07 |

Each prototype ends with a short written result. Also choose the push gateway, and check facts in Phase 3 that came only from search summaries.

### GT-2: Build on this design?

- PT-01 to PT-04 pass, or the owner accepts a written alternative. The [prototype rules](../03-technical-research/impact-and-prototypes.md#decision-after-the-prototypes) apply.
- The lawyer has confirmed that encryption, hosting location and the operator's duties are workable.
- Estimates have been revised using real results.
- The owner approves the budget and target date.

**If GT-2 is not passed, full development does not start.**

**Changed on 2026-12-26 (D-33):** the owner started Stage 2 before GT-2. The phone tests of PT-01 to PT-04 now come first in Stage 2, using the real app's Matrix connector. If PT-01 or PT-03 fails, development stops for a decision. The other conditions move to GT-2b.

### GT-2b: May a real person use it?

Until every item is true, only the owner's own number and invented accounts are used.

- The lawyer has confirmed that encryption, hosting location and the operator's duties are workable, and has set the minimum age.
- PT-01 to PT-04 pass on a real phone.
- Encryption in transit, real networks and the verified web address for returning to the app are tested on a private test server.
- Real SMS codes arrive on each main network, and a daily spending limit works.
- Notifications (PT-05), custom features (PT-07) and capacity (PT-06) have results, on five popular phone models where possible.
- A backup person is named for outages and security updates.

## Stage 2: Sign-up and first chats

**Goal:** two people can register on Android and exchange encrypted messages.

- Project structure, automated checks, test systems and shared design tokens
- Phone sign-up, profile and username
- One-to-one text chat with message states and offline sending
- Android notifications

**Shown working:** two phones on different networks chat, including after one has been offline.

## Stage 3: Web and recovery

**Goal:** history follows the user to a browser and to a new phone.

- QR linking, device list and removal
- Web app with full history
- Recovery key, new phone and lost phone journeys

**Shown working:** a user links a browser, loses the phone and recovers everything on a new one. From here, the team uses the app for its own daily chat.

## Stage 4: People, groups and media

**Goal:** the app is useful for real groups of friends.

- Contacts, optional matching, search and invitations
- Groups and admin controls
- Photos, files, voice messages and the shared gallery

**Shown working:** a 256-member test group exchanges messages and photos on both platforms.

## Stage 5: Privacy, safety and settings

**Goal:** the app is safe to offer to the public.

- Privacy settings, last seen and security codes
- Blocking, message requests, reports and the staff console
- Reactions, replies, deletion, search and chat organisation
- Account deletion, number change and PIN
- Remaining notification and appearance settings

### GT-3: Are the features complete?

- Every *Must* requirement passes its acceptance criteria on Android and web.
- Any *Should* requirement not finished has been moved, with the owner's agreement.
- No known bug loses messages or weakens privacy.
- The apps use an encryption library version without the fault found in PT-02 (R-27).
- A replaced recovery key opens nothing on the server, tested directly against its data (CR-24).
- The stand-by device passes its tests, including long absences and large groups, and can be switched off without other effects (CR-27).

New features stop here.

## Stage 6: Hardening and review

**Goal:** prove that the product is secure, reliable and usable.

- Independent security review and penetration test, then fixes and a re-check
- Load, failure, restore and poor-network tests
- Accessibility and Bangla text checks
- Staff training for safety, support and outages

The security reviewer should be booked during Stage 3, as lead times can be long.

### GT-4: Can outsiders use it?

- No high-severity security findings remain open.
- Restore and standby tests meet their targets.
- Privacy policy, terms and age rules are approved by the lawyer.
- Safety reviewers and on-call people are in place.

## Stage 7: Beta and launch

**Goal:** release gradually and learn safely.

| Step | People | Moves on when |
|---|---|---|
| Closed beta | About 50 invited | One week without a serious fault |
| Wider beta | About 500 invited | Two weeks on target for delivery, crashes and SMS |
| Public release | 5%, then 25%, then everyone on Google Play | Each step stays on target for several days |

Group sizes are proposals. Google Play may set its own testing rules for new accounts, which must be checked in Stage 0.

### GT-5: Launch to the public?

The [launch checklist](quality-and-launch.md#launch-checklist) is complete and the owner approves.

## After launch

First month: watch closely, fix faults and answer users. Then use real evidence to choose the next work. A suggested order is:

1. Unfinished *Should* and *Could* requirements
2. A way for iPhone users to join (L-08)
3. Bangla interface and further countries (L-09)
4. Voice and video calls (L-01 to L-04)
5. Message editing, typing indicator, web message search and video playback (L-05, L-06, L-10, L-07)
