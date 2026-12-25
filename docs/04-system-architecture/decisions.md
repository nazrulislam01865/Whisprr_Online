# Decisions

## Architecture decisions

| ID | Decision | Why | Alternative rejected |
|---|---|---|---|
| ADR-01 | Build on Matrix, closed to other servers | Meets history and recovery needs with existing software (D-14) | Custom service with MLS |
| ADR-02 | Run Synapse unmodified, extended only by a small policy module | Easier security updates; simpler licence position | A modified copy |
| ADR-03 | One Whisprr service with internal modules | A small team can run it; parts can be split later | Many small services |
| ADR-04 | Random permanent account IDs | Phone numbers and usernames can change; less linking of data | Using the username or number |
| ADR-05 | Keep names and photos outside Matrix profiles | Lets privacy settings be enforced | Matrix profiles |
| ADR-06 | Turn off Matrix presence and provide our own | Respects last seen settings; stores less | Built-in presence |
| ADR-07 | Send delivered signals as encrypted device messages | Meets FR-MSG-04 without changing the server | Dropping the delivered state |
| ADR-08 | Encrypt the emoji but leave the link to the message visible | Protects the emoji without waking phones needlessly | Hiding the whole reaction, or standard readable reactions |
| ADR-09 | Generate the recovery key | Cannot be guessed; needs no special hardware | A password chosen by the user |
| ADR-10 | Send only to devices signed by their owner | Blocks the easiest hidden-device attack | Trusting the server's device list |
| ADR-11 | Three servers with simple container scripts | Enough for the expected load, and cheaper to run | Kubernetes |
| ADR-12 | Native Kotlin app and React web app | Best use of the official Matrix libraries | One shared codebase |
| ADR-13 | Put Matrix behind one connector in each app | Limits the effect of library changes | Using it throughout the code |

### Hooks used in Synapse

The policy module uses hooks that Synapse documents without an "experimental" warning: `user_may_invite`, `user_may_join_room`, `user_may_create_room` and `check_event_for_spam`. It avoids `check_event_allowed` and `user_may_send_state_event`, which are marked experimental (S-38).

### Known limits in Synapse

| Limit | Response |
|---|---|
| Its list of media in a chat leaves out encrypted chats (S-38) | The user's app reports which attachments to delete, and the service checks ownership |
| Removed messages stay in the database for 7 days by default (S-38) | Set to one day (CR-11) |
| Erasing a user leaves their messages visible to people who were in the chat (S-38) | Matches CR-09 |

## Requirement changes

The owner accepted these on 2026-12-25 (D-17), and the Phase 2 documents have been updated.

| ID | Affects | Change |
|---|---|---|
| CR-09 | BR-26, BR-27 | Deleting an account does not remove encrypted messages already sent to other people. They stay in those chats, on devices and on the server |
| CR-10 | FR-PRV-06, US-17 | A message request shows the sender's name and username. The message appears only after accepting |
| CR-11 | BR-16 | A message deleted for everyone disappears at once from connected devices. Its encrypted copy leaves the server within a day, and backups within a further 30 days |

## Risks added

| ID | Likelihood | Impact | Risk | Proposed response |
|---|---|---|---|---|
| R-17 | Medium | High | The authentication service does not support the smooth native login or session control needed | Test first in PT-04. Fallback: a hosted sign-in page |
| R-18 | Medium | Medium | Delivered signals create too much traffic in large groups | Group them; if needed, show delivered only in one-to-one chats |
| R-19 | Medium | Medium | False reports use invented message text | Tell reviewers the text is unproven; look for repeated reports; offer appeals |
| R-20 | High | High | Too few people to operate, support and moderate the service | Name owners for operations, security and safety before launch |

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

Two technical points remain to be checked in the prototypes: which push gateway to use, including its licence and Web Push support, and the exact session controls of the authentication service.
