# Team and estimates

These are planning estimates based on judgement, not on past data from this team or quotes. They should be replaced after the prototypes, when real progress can be measured.

## One owner with Claude

The owner builds alone with Claude (D-32). The tables below assumed three engineers and are kept only for comparison.

| What now sets the pace | Why |
|---|---|
| The owner's hours each week | Decisions, screen reviews and phone tests need the owner |
| Real phones, networks and SMS | These tests cannot be done in the cloud |
| Legal answers, accounts and store checks | Outside anyone's control here |
| The independent security review | Cannot be done by the owner or Claude |
| The beta | At least three weeks, whatever the team |

**No total is given yet.** It would be a guess until the phone tests are done, sign-up works, and the owner's weekly hours are known (Q-33).

**Roles that still need another person:** the lawyer, the security reviewer, and a backup for outages and abuse reports.

## Roles

| Role | Needed for | Assumed |
|---|---|---|
| Android engineer | Kotlin app, encryption library, notifications | Full time |
| Web engineer | React app, browser storage and encryption | Full time |
| Server engineer | Whisprr service, Matrix servers, hosting and monitoring | Full time |
| Product designer | Missing screens, web layouts, Bangla checks | Part time |
| Tester and project lead | Plans, testing on real phones, releases, coordination | Part to full time |
| Lawyer | Bangladeshi law, terms, privacy policy, licences | As needed |
| Independent security reviewer | Encryption design, apps and servers | One review, plus a re-check |
| Safety reviewer and backup | Abuse reports and appeals | From the beta onwards |
| On-call person and backup | Outages and security updates | From the beta onwards |

One person may hold several roles, but the security reviewer must be independent. At least one engineer should have experience with encrypted apps, or be given time to learn the Matrix libraries.

## Effort in person-weeks

| Stage | Android | Web | Server | Design | Test and lead | Total | Calendar weeks |
|---|---|---|---|---|---|---|---|
| 0. Prepare | 0 | 0 | 1 | 3 | 3 | 7 | 3 |
| 1. Prototypes | 6 | 5 | 6 | 5 | 2 | 24 | 6 |
| 2. Sign-up and first chats | 9 | 4 | 9 | 5 | 4 | 31 | 9 |
| 3. Web and recovery | 8 | 9 | 4 | 4 | 5 | 30 | 9 |
| 4. People, groups and media | 9 | 9 | 6 | 4 | 5 | 33 | 9 |
| 5. Privacy, safety and settings | 8 | 7 | 9 | 3 | 5 | 32 | 9 |
| 6. Hardening and review | 6 | 6 | 6 | 1 | 6 | 25 | 6 |
| 7. Beta and launch | 4 | 3 | 4 | 1 | 4 | 16 | 6 |
| **Total** | **50** | **43** | **45** | **26** | **34** | **198** | **57** |

Calendar weeks follow the busiest role in each stage. Stage 0 has a minimum of 3 weeks and Stage 7 a minimum of 6, because decisions, beta testing and store review take time whatever the team size.

## Likely duration

| Team | If the estimates hold | With 50% added for the unexpected |
|---|---|---|
| Three engineers: Android, web and server | 57 weeks, about 13 months | 86 weeks, about 20 months |
| Two engineers: one for both apps, one for server | 96 weeks, about 22 months | 144 weeks, about 33 months |

Plan with the higher figure. Holidays, hiring, sickness and waiting for legal answers are not counted separately. Adding more people would shorten some stages, but not in proportion, because the encryption, linking and recovery work must happen in order.

## Budget

No total is given, because rates and team size are unknown (Q-08). Work it out as follows:

| Item | How to estimate |
|---|---|
| Building the product | 198 person-weeks multiplied by the average weekly rate, then add 50% |
| Hosting and running | About $650 to $900 a month at 10,000 users ([Phase 3 estimate](../03-technical-research/platform-options.md#cost-estimate-for-the-first-year)); less while testing |
| Security review | Get at least two quotes during Stage 1 |
| Legal work | Get a quote during Stage 0 |
| Test phones | At least five models popular in Bangladesh |
| After launch | Ongoing engineering, support, safety review and on-call time |

**After launch,** the service still needs people. Matrix security updates, abuse reports and outages cannot wait, so plan for at least one engineer and one safety reviewer on a continuing basis.
