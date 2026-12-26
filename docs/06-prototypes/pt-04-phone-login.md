# PT-04 result: Phone login

**Result: the server part passed on 2026-12-25, with two custom login pages. The Android part is still to be tested.**

Someone can enter a phone number and code in Whisprr Online's own screens and be signed in to Matrix with no extra taps. The hosted sign-in page planned as a fallback for R-17 is not needed, unless the Android test shows a problem.

## What was tested

Unmodified Synapse 1.167.1 and Matrix Authentication Service 1.31.1 ("the login server"), with a small stand-in for the Whisprr service. A test program and a headless browser played the Android app. All phone numbers were invented and no SMS was sent.

All 14 scenarios were run twice from empty databases, with the same results. The [saved output](pt-04-output.txt) is from the second run, and the [code](../../prototypes/pt-04-phone-login/README.md) can repeat it.

## Results

| # | Scenario | Result |
|---|---|---|
| 1 | New number, correct code | Pass |
| 2a | Standard login pages | **Fail:** one tap on "Continue" is needed |
| 2b | Custom login pages | Pass: no taps, about 0.1 seconds on a local machine |
| 3 | Same number on a new phone | Pass: same account, old phone refused |
| 3b | Two phones signing in together | Pass: one remains, once its app reports that login is complete |
| 4 | Linked browser when the phone changes | Recorded: the browser **stays signed in** |
| 5 | Wrong, expired or reused codes; too many attempts | Pass: all refused |
| 6 | Reused, expired or stolen tickets | Pass: all refused |
| 6b | Another app uses the browser's login | Pass: refused, with the custom pages |
| 6c | Different number in the same browser | Pass |
| 6d | The app stops midway, then a different number signs in | Pass, with the custom pages |
| 7 | Password login, open registration and other ways around | Pass: all refused |
| 8 | Phone numbers in Matrix databases and logs | Pass: none found |
| 9 | Whisprr service unavailable | Pass: login stops; existing sessions continue and renew |

## What we learned

1. **The standard "Continue" page is not only a nuisance.** The login server keeps the browser signed in. After an interrupted login, the next person using that browser was signed in to **the first person's account**. When the page was simply skipped, another app on the phone could take over the account silently.
2. **The fix is on the server.** The custom page continues only if the person has just signed in as part of the same request. Otherwise it clears the old session and requires a new code. The app also closes the browser session after login, as a second protection.
3. **Tickets can be tied to one app.** Each ticket works once, for one minute, and only with the secret held by the app that asked for it. A stolen ticket is useless.
4. **New users need a placeholder name.** Otherwise the login server asks for one. Real names stay in the Whisprr service, as planned (ADR-05).
5. **Ending a session can be slightly delayed.** Synapse remembers valid sessions briefly. In the tests, an ended session was refused within about a tenth of a second, but this could take longer on a busy server.
6. **The old phone is signed out just before the new login finishes.** If the new login then fails, the user must request another code.

## Design changes

The owner accepted these on 2026-12-26 (D-21), and the architecture has been updated. Blocking unknown apps (CR-14) was not tested here. [PT-01](pt-01-encrypted-chat.md) later confirmed it.

| ID | Affects | Change |
|---|---|---|
| CR-12 | ADR-02, [sign-up flow](../04-system-architecture/key-flows.md#sign-up-or-sign-in-on-android) | Use the two custom login pages. The server programs stay unmodified, but the pages must be retested with every update |
| CR-13 | Sign-up flow | Tie each ticket to the app's login request; add a "login complete" step that closes the browser session and settles two-phone races |
| CR-14 | [Security](../04-system-architecture/security-and-privacy.md) | Block unknown apps from registering with the login server. They could register in this test, although they could not use a ticket |

## Limits

- **No Android app was used.** Still to check: the real browser hop, returning to the app, and use of a verified web address instead of a custom app link, which other apps can imitate.
- The Matrix app libraries were not used. The test program followed the same login standard directly.
- Everything ran on one machine without TLS, under light load.
- The numbers were searched for in databases and logs in their usual written forms only.
- This is not a security review. The custom pages and ticket design must be part of the independent review.

## Questions

| ID | Priority or outcome | Question | Recommendation |
|---|---|---|---|
| Q-31 | Answered: yes (D-22) | Should linked browsers stay signed in when the phone changes? | Yes, so that a browser can help recover messages. Show the list on the new phone, with one button to remove them all |
| Q-32 | Medium | Do the custom pages have to be published under the login server's AGPL licence? | Assume yes and publish them. Ask the lawyer together with Q-30 |

**About Q-31:** mobile numbers are sometimes given to new customers. A previous owner's browser would then stay signed in to the account until removed, so the prompt on the new phone matters.

## Next step

Continue with PT-01 (encrypted chat), and finish PT-04 on a real Android phone when development tools are available. PT-01 to PT-03 also need an Android environment.
