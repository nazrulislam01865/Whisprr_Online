# Rules and compliance

This is research, not legal advice. The legal sources were commentary and news seen through search summaries, and some disagree. A qualified Bangladeshi lawyer must confirm every point against the official Gazette before Phase 4 is approved.

## Data protection in Bangladesh

| Point | Finding | Certainty |
|---|---|---|
| Status | Parliament is reported to have passed the Personal Data Protection Act, 2026 (Act No. 63 of 2026) on 9 April 2026, replacing the 2025 ordinance (S-32) | Medium: one source says it was not enacted by mid-2026 |
| In force | Reported to apply from 6 November 2025, except sections 23 and 31 to 35, which start later (S-32) | Medium: another source gives 15 April 2026 |
| Children | Consent from a parent or lawful representative is reported to be required (S-32) | Medium |
| Data breaches | The authority must be told of breaches that may cause material harm; detailed rules may follow (S-32) | Medium |
| Local storage | Early 2026 changes narrowed the duty to store data in Bangladesh. Sources disagree on whether it covers only critical national systems or also "restricted" personal data (S-33) | Low |

## Encryption and access to data

- A draft regulation from the telecom regulator (BTRC) would require messaging services to identify who first sent a message when ordered. Critics say this conflicts with end-to-end encryption. No evidence was found that it has become law (S-34).
- A Cyber Security (Amendment) Bill passed on 30 June 2026 reportedly lets authorities request user data and block content (S-34).
- Whisprr Online could not provide message text it cannot read. It could be asked for what it does hold, such as phone numbers, chat membership and timing. This makes the Matrix trade-off a legal question as well as a privacy one.

## Questions for the lawyer

1. Which data protection law is in force, and which duties apply to a small messaging service?
2. May user data be hosted in Singapore? Is a copy in Bangladesh needed?
3. Is end-to-end encrypted messaging allowed, and is any licence or registration needed?
4. How must requests from authorities be handled, and may users be told?
5. What age limit and parental consent process are required?
6. How quickly must breaches be reported, and to whom?

## Google Play

| Policy | What it means | Requirement |
|---|---|---|
| Account deletion | Offer deletion in the app and through a web link (S-35) | FR-ACC-08, FR-ACC-09 |
| User content | Let users report content and people, and block people, including in direct messages (S-36) | FR-PRV-05, FR-PRV-07 |
| Child safety | Social apps must publish standards against child abuse, offer in-app reporting and name a contact (S-36) | New: see CR-08 |
| Android version | New apps must target Android 16 (S-21) | Development plan |
| Developer identity | Google is extending identity checks for developers worldwide in 2027 (S-37) | Register the legal owner early |

Google may also ask for a data safety declaration, which must match the privacy policy.

## Software licences

| Component | Licence | Meaning |
|---|---|---|
| Matrix client libraries | Apache-2.0 | Can be used in closed-source apps, with notices kept |
| Synapse | AGPL-3.0 or commercial | Changes offered to users over a network must be published, unless a commercial licence is bought |
| Element X, libsignal | AGPL-3.0 | Not used in the recommended design |

Before launch, produce a full list of third-party components and their licences.
