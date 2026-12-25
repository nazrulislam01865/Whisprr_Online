# Impact and prototypes

## Requirement changes

The owner accepted these with the Matrix direction on 2026-12-25 (D-16). The Phase 2 documents have been updated.

| ID | Affects | Change | Effect on users |
|---|---|---|---|
| CR-01 | FR-DEV-04, FR-DEV-05, NFR-PER-06 | History loads from encrypted server storage, unlocked by keys from the phone, instead of being sent by the phone | Faster linking; the phone need not stay connected |
| CR-02 | AS-08, BR-29, data table | Encrypted messages stay on the server until the user or chat deletes them, instead of for up to 30 days | History is reliable, but the service holds more encrypted data |
| CR-03 | FR-MSG-03 | The emoji in a reaction is encrypted. The server can still see that someone reacted to a message | Small privacy limit to disclose |
| CR-04 | Data table | State clearly that the server can see chat membership, group names, sender and time | Must appear in the privacy policy |
| CR-05 | FR-BAK-01 to FR-BAK-08 | Backup protects the keys to stored messages, not a separate copy of them. A strong recovery key is recommended over a password | Less storage and data use; a key must be kept safe |
| CR-06 | FR-BAK-04 | Remove the Wi-Fi-only option, as key backups are very small | One fewer setting |
| CR-07 | FR-CHT-06 | Launch full-text search on Android first; add it to the web later if the prototype is slow | Web search initially covers names only |
| CR-08 | Safety | Add published child safety standards and a named contact | Needed for Google Play |

CR-05 also settles Q-20: attachments are recoverable without a separate backup copy.

## Prototypes

Each tests a risk that reading alone cannot settle. The code is for learning and would not go into the product.

| ID | Tests | Passes when |
|---|---|---|
| PT-01 | Encrypted chat between a Kotlin app and a web page | One-to-one and 256-member group messages arrive and decrypt on both, including after someone joins or leaves |
| PT-02 | QR linking and full history | A browser links by QR code and loads 50,000 messages; it keeps working with the phone off and resumes after a lost connection |
| PT-03 | Recovery on a new phone | Messages and attachments return using only the phone number and recovery key; a wrong key does no harm |
| PT-04 | Phone login | An SMS code creates and signs in to a Matrix account, with one active phone per account |
| PT-05 | Delivery on real phones | Notifications arrive within 10 seconds on at least five phone models popular in Bangladesh, on every network, after an hour idle |
| PT-06 | Capacity | The server handles 28 messages a second, twice the expected peak, within the Phase 2 delivery target |
| PT-07 | Custom features | Delivered status and encrypted reactions work on Android and the web |

### Decision after the prototypes

- **PT-01 to PT-04 all pass:** continue with Matrix.
- **PT-02 fails because of the QR sign-in service only:** keep Matrix and build a custom linking step, after a security review.
- **PT-01 or PT-03 fails:** stop and reconsider the MLS option before building further.
- **PT-05 to PT-07 fall short:** adjust the design or scope; the overall direction can stand.

Phase 5 will schedule this work.

## Risks updated

| Risk | Change |
|---|---|
| R-01 Large first release | Lower with Matrix, since history and recovery use one existing mechanism |
| R-04 No iPhone users | Now measurable: about 9% of mobile use in Bangladesh (S-28) |
| R-05 Browser storage limits | Lower, because history can be downloaded again |
| R-08 SMS cost | Low with a local provider; high with an international one |
| R-10 Legal conflict | Unchanged and still serious; legal advice is urgent |

| ID | Likelihood | Impact | New risk | Proposed response |
|---|---|---|---|---|
| R-14 | Medium | High | Reliance on Matrix software and its future licence or direction | Keep it behind a clear internal boundary; follow security notices; budget for updates |
| R-15 | Medium | Medium | Custom features drift from what Matrix supports and break after updates | Keep additions few and covered by automated tests |
| R-16 | Medium | High | Server knowledge of who talks to whom is exposed or demanded | Collect and log as little as possible; restrict access; explain it openly |

## New questions

| ID | Priority or outcome | Question | Needed by |
|---|---|---|---|
| Q-23 | Answered: yes (D-14) | Is Matrix accepted as the direction, including what the server can see? | Phase 4 |
| Q-24 | Answered: yes (D-15) | May encrypted messages stay on the server until deleted? | Phase 4 |
| Q-25 | Assumed yes (AS-17) | Is a prototype stage approved before full development? | Phase 5 |
| Q-26 | Medium | Should users get a generated recovery key, choose a password, or have both options? | Phase 4 |
| Q-27 | High | Who will provide Bangladeshi legal advice, and when? | Phase 4 approval |
