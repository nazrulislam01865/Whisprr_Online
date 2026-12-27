# Decisions

## Architecture decisions

| ID | Decision | Why | Alternative rejected |
|---|---|---|---|
| ADR-01 | Build on Matrix, closed to other servers | Meets history and recovery needs with existing software (D-14) | Custom service with MLS |
| ADR-02 | Run Synapse and the authentication service unmodified, extended only by a small policy module and three custom login pages | Easier security updates; simpler licence position | A modified copy |
| ADR-03 | One Whisprr service with internal modules | A small team can run it; parts can be split later | Many small services |
| ADR-04 | Random permanent account IDs | Phone numbers and usernames can change; less linking of data | Using the username or number |
| ADR-05 | Keep names and photos outside Matrix profiles | Lets privacy settings be enforced | Matrix profiles |
| ADR-06 | Turn off Matrix presence and provide our own | Respects last seen settings; stores less | Built-in presence |
| ADR-07 | Send delivered signals as encrypted device messages | Meets FR-MSG-04 without changing the server | Dropping the delivered state |
| ADR-08 | Encrypt the emoji but leave the link to the message visible | Protects the emoji without waking phones needlessly | Hiding the whole reaction, or standard readable reactions |
| ADR-09 | Generate the recovery key | Cannot be guessed; needs no special hardware | A password chosen by the user |
| ADR-10 | Send only to devices signed by their owner, and hide messages from unsigned ones | Blocks the easiest hidden-device attack. The libraries do not do this by default (PT-01) | Library defaults, or trusting the server's device list |
| ADR-11 | Three servers with simple container scripts | Enough for the expected load, and cheaper to run | Kubernetes |
| ADR-12 | Native Kotlin app and React web app | Best use of the official Matrix libraries | One shared codebase |
| ADR-13 | Put Matrix behind one connector in each app | Limits the effect of library changes | Using it throughout the code |
| ADR-14 | Replace three authentication service pages so that login and browser approval need no extra tap | Removes the extra taps and prevents a leftover session opening the wrong account (PT-04, PT-02) | Standard page, or a hosted sign-in page |
| ADR-15 | Tie each login ticket to the app's own request | A stolen ticket is useless | A ticket anyone could use |
| ADR-16 | Set chat history to `joined` in groups and `invited` in one-to-one chats, and lock the history and encryption settings | With Matrix's usual setting, apps give newcomers the keys to earlier messages (PT-01). In one-to-one chats, a new person must be able to read the first message after accepting (CR-28) | Matrix's usual `shared` setting |
| ADR-17 | Give every account an encrypted key backup | Linked browsers need it for full history, even when recovery was skipped | A backup only when recovery is on |
| ADR-18 | The phone approves a browser with a one-time ticket from the Whisprr service | The phone's browser is not signed in to the authentication service, so approval would otherwise need another SMS code (PT-02) | A second SMS code, or a browser that stays signed in |
| ADR-19 | The Whisprr service sets aside the locked key backup before a new phone is signed in | A thief who takes over the number could delete a copy that the signed-in phone can reach (PT-03) | Leaving the old copy in Synapse |

### Hooks used in Synapse

The policy module uses hooks that Synapse documents without an "experimental" warning: `user_may_invite`, `user_may_join_room`, `user_may_create_room` and `check_event_for_spam`. It avoids `check_event_allowed` and `user_may_send_state_event`, which are marked experimental (S-38).

The lock in ADR-16 is in `services/policy/`. Automated tests act as a modified app against the real Synapse on every push:

- **New chats** without encryption or with another history setting are refused.
- **Later changes** to the history, encryption or access settings are refused.
- **A third person** cannot be added to a one-to-one chat, by invitation or by joining. The server recognises a one-to-one chat by its history setting.
- **Two ways around the hooks** were found in Synapse's code and closed: invitations by email or phone number, and replacing a chat with a new version of it.

One small gap remains. Someone who is invited, and already knows the exact internal ID of a message, can fetch that message's encrypted form before accepting. The server never shows them the ID.

### Known limits in Synapse

| Limit | Response |
|---|---|
| Its list of media in a chat leaves out encrypted chats (S-38) | The user's app reports which attachments to delete, and the service checks ownership |
| Removed messages stay in the database for 7 days by default (S-38) | Set to one day (CR-11) |
| Erasing a user leaves their messages visible to people who were in the chat (S-38) | Matches CR-09 |

## Requirement changes

The owner accepted CR-09 to CR-11 on 2026-12-25 (D-17), CR-12 to CR-14 on 2026-12-26 (D-21), CR-15 to CR-27 on the same day (D-24, D-25, D-27, D-28, D-30, D-31), and CR-28 on 2026-12-27 (D-34). The documents have been updated.

| ID | Affects | Change |
|---|---|---|
| CR-09 | BR-26, BR-27 | Deleting an account does not remove encrypted messages already sent to other people. They stay in those chats, on devices and on the server |
| CR-10 | FR-PRV-06, US-17 | A message request shows the sender's name and username. The message appears only after accepting |
| CR-11 | BR-16 | A message deleted for everyone disappears at once from connected devices. Its encrypted copy leaves the server within a day, and backups within a further 30 days |
| CR-12 | ADR-02, sign-up flow | Use two custom login pages, retested with every authentication service update |
| CR-13 | Sign-up flow | Tie tickets to the app's request, and add a "login complete" step |
| CR-14 | Security | Block unknown apps from registering with the authentication service |
| CR-15 | FR-GRP-09 | Every chat is created with history set to `joined` (one-to-one chats: see CR-28). The policy module refuses chats created without these settings, and later changes to the history or encryption settings |
| CR-16 | ADR-10 | Both apps send only to signed devices and hide messages from unsigned ones, with an automated test in every release |
| CR-17 | Operations | Raise the message and invitation limits to suit chat, and add people to large groups in batches |
| CR-18 | FR-BAK-01, FR-BAK-03, FR-BAK-08 | Always keep an encrypted copy of message keys. Turning recovery off stops the recovery key, not the copy |
| CR-19 | ADR-02, link a browser | The Whisprr service gives a signed-in phone a one-time ticket to approve one browser code, and checks the four-browser limit at the same step. This adds a third custom login page |
| CR-20 | Operations | Limit how many QR codes one network address can open |
| CR-21 | Launch, release testing | Report the library fault that loses messages (R-27), do not launch without a fixed version, and test for it in every release |
| CR-22 | Operations | Raise the limit on new chats, as CR-17 did for messages and invitations |
| CR-23 | FR-BAK-05, start fresh | Keep the old locked key backup for 30 days after someone starts fresh, instead of deleting it at once. Confirmed in PT-03 |
| CR-24 | FR-BAK-07, FR-BAK-08 | Replace or turn off the recovery key with our own steps, because the library's function leaves the old key working. Test the direct attack with an old key in every release |
| CR-25 | Whisprr service, data kept | The service sets the locked copy aside before a new phone is signed in, deletes it after 30 days, and gives a one-time permission to start fresh |
| CR-26 | FR-BAK-05, US-02 | Ask for the recovery key straight after the SMS code, warn about messages that may stay locked, and suggest linking a browser. The stand-by device was tested first, then added by CR-27 |
| CR-27 | FR-BAK-05, US-02, operations | Add the stand-by device for people who turn recovery on, using our own steps and behind a switch. Test it in every release, and report the server fault to Synapse's developers |
| CR-28 | CR-15, ADR-16, FR-PRV-06, [contact someone new](key-flows.md#contact-someone-new) | In one-to-one chats only, set history to `invited`, so that a new person can read the first message after accepting. Groups stay on `joined`. The policy module refuses to add a third person to a one-to-one chat |

With `joined`, a message sent before the other person accepts can never be read by them. This was tested on 2026-12-26 with two contacts on the local system: unreadable in 2 of 2 runs with `joined`, readable after accepting in 2 of 2 runs with `invited`, and never visible before accepting.

## Risks added

| ID | Likelihood | Impact | Risk | Proposed response |
|---|---|---|---|---|
| R-17 | Low | High | The authentication service does not support the smooth native login or session control needed | Server side confirmed in PT-04. Android still to test. Fallback: a hosted sign-in page |
| R-18 | Medium | Medium | Delivered signals create too much traffic in large groups | Group them; if needed, show delivered only in one-to-one chats |
| R-19 | Medium | Medium | False reports use invented message text | Tell reviewers the text is unproven; look for repeated reports; offer appeals |
| R-20 | High | High | Too few people to operate, support and moderate the service. One owner now works alone with Claude (D-32) | Name a backup before the first real user (GT-2b), and owners for operations, security and safety before launch |
| R-27 | Medium | High | A fault in the Matrix encryption library permanently loses the first message when two people start writing at the same moment (PT-02) | Report it and launch only with a fixed version. Fallback: maintain our own corrected copy, after a security review |
| R-28 | High | Medium | Messages sent while someone has no working phone stay locked for good, even with the recovery key (PT-03) | With recovery on, the stand-by device prevents this (CR-27). It is experimental, so the app also warns the user and suggests linking a browser. People without recovery or a browser remain exposed |

## Questions

| ID | Priority | Question | Recommendation |
|---|---|---|---|
| Q-18 | High | Who legally operates the service, and may data be held in Singapore? | Ask the lawyer now |
| Q-19 | High | Who reviews reports, and how quickly? | One named person and a backup; first review within 24 hours |
| Q-21 | Medium | May users skip recovery setup? | Yes, with a clear warning and later reminders |
| Q-22 | Medium | What is the minimum age? | Decide with the lawyer |
| Q-26 | Answered (D-18) | Should the recovery key be generated or chosen? | Generated |
| Q-27 | High | Who will provide legal advice, and when? | Before full development starts |
| Q-28 | Answered (D-18) | What if someone forgets their registration PIN? | Allow registration after 7 days without use of the PIN |
| Q-29 | High | Which internet domain will the product use? | Choose before the first real account, as it is hard to change |

Two technical points remain to be checked in the prototypes: which push gateway to use, including its licence and Web Push support, and the login step on a real Android phone.
