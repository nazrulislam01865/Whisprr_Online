# Whisprr Online documentation

Whisprr Online is a private chat application for Android and the web. This folder holds its blueprint, produced in five planning phases that the owner has approved. Product development has not started; prototypes have.

**Next step:** complete [Stage 0](05-development-roadmap/stages-and-gates.md#stage-0-prepare) and the [owner actions](05-development-roadmap/risks-and-decisions.md#actions-for-the-owner).

## Phases

| Phase | Topic | Status |
|---|---|---|
| 1 | [Design investigation](01-design-investigation/README.md) | Approved 2026-12-25 |
| 2 | [Requirements engineering](02-requirements/README.md) | Approved 2026-12-25 |
| 3 | [Technical research](03-technical-research/README.md) | Approved 2026-12-25 |
| 4 | [System architecture](04-system-architecture/README.md) | Approved 2026-12-25 |
| 5 | [Development roadmap](05-development-roadmap/README.md) | Approved 2026-12-25 |

## Prototypes

| Prototype | Result |
|---|---|
| [PT-01 Encrypted chat](06-prototypes/pt-01-encrypted-chat.md) | Library part passed; Android part not yet tested |
| [PT-02 QR linking and history](06-prototypes/pt-02-qr-linking.md) | Library part passed, with one library fault to fix before launch; Android part not yet tested |
| [PT-03 Recovery](06-prototypes/pt-03-recovery.md) | Library part passed; stand-by device works and is accepted; Android part not yet tested |
| [PT-04 Phone login](06-prototypes/pt-04-phone-login.md) | Server part passed; Android part not yet tested |

## Decision log

| ID | Date | Decision | Decided by |
|---|---|---|---|
| D-01 | 2026-12-25 | "Luma", the name in the design files, is a placeholder. The product name is Whisprr Online. | Owner |
| D-02 | 2026-12-25 | The first platforms are Android and web. | Owner |
| D-03 | 2026-12-25 | Phase 1 follows the standard design investigation scope, as no dedicated prompt was supplied. | Owner |
| D-04 | 2026-12-25 | Phase 1 is approved. | Owner |
| D-05 | 2026-12-25 | Phase 2 follows the scope proposed after Phase 1, as no dedicated prompt was supplied. | Owner |
| D-06 | 2026-12-25 | The first release has no voice, video or group calls. | Owner |
| D-07 | 2026-12-25 | Messages are end-to-end encrypted from launch. | Owner |
| D-08 | 2026-12-25 | People sign in on the web by scanning a QR code from the Android app. | Owner |
| D-09 | 2026-12-25 | A linked browser shows full message history. | Owner |
| D-10 | 2026-12-25 | An encrypted backup is available at launch. | Owner |
| D-11 | 2026-12-25 | People are found by optional phone contact matching and by username. | Owner |
| D-12 | 2026-12-25 | The first release is for Bangladesh, with expansion to other countries planned for. | Owner |
| D-13 | 2026-12-25 | Phase 2 is approved. Its assumptions stand until changed. | Owner |
| D-14 | 2026-12-25 | Phase 3 is approved. Whisprr Online will be built on Matrix, subject to the prototypes. | Owner |
| D-15 | 2026-12-25 | Encrypted messages may stay on the server until deleted. | Owner |
| D-16 | 2026-12-25 | Requirement changes CR-01 to CR-08 are accepted. | Owner |
| D-17 | 2026-12-25 | Phase 4 is approved, including requirement changes CR-09 to CR-11. Hosting location stays provisional until a lawyer confirms it. | Owner |
| D-18 | 2026-12-25 | The app generates the recovery key, and a forgotten registration PIN can be bypassed after 7 days. | Owner |
| D-19 | 2026-12-25 | Phase 5 is approved, which completes the planning blueprint. Application code needs a separate go-ahead. | Owner |
| D-20 | 2026-12-25 | The server part of prototype PT-04 may start before checkpoint GT-1, using throwaway code and invented data only. | Owner |
| D-21 | 2026-12-26 | The design changes from the phone login prototype, CR-12 to CR-14, are accepted. | Owner |
| D-22 | 2026-12-26 | Linked browsers stay signed in when the phone changes. The new phone shows the list, with one button to remove them all. | Owner |
| D-23 | 2026-12-26 | The server, web and library part of prototype PT-01 may start before checkpoint GT-1, on the same terms as D-20. | Owner |
| D-24 | 2026-12-26 | The design changes from the encrypted chat prototype, CR-15 to CR-17, are accepted. | Owner |
| D-25 | 2026-12-26 | An encrypted copy of each user's message keys is always kept on the server, even without a recovery key, so that linked browsers can show full history. Only the user's own devices can open it. | Owner |
| D-26 | 2026-12-26 | The server, web and library part of prototype PT-02 may start before checkpoint GT-1, on the same terms as D-20. | Owner |
| D-27 | 2026-12-26 | The design changes from the QR linking prototype, CR-19 to CR-22, are accepted. | Owner |
| D-28 | 2026-12-26 | When someone starts fresh on a new phone, the old locked copy of their message keys is kept for 30 days. The recovery key can restore it during that time. | Owner |
| D-29 | 2026-12-26 | The server, web and library part of prototype PT-03 may start before checkpoint GT-1, on the same terms as D-20. | Owner |
| D-30 | 2026-12-26 | The design changes from the recovery prototype, CR-24 to CR-26, are accepted. The stand-by device is tested first and decided later. | Owner |
| D-31 | 2026-12-26 | The stand-by device (CR-27) is added to the design for people who turn recovery on, behind a switch so it can be turned off. | Owner |

## Working rules

- Planning work goes to the `planning/chat-app-discovery` branch, never directly to `main`.
- Application source code is not changed during planning. Prototype code stays in `prototypes/` and is never used in the product.
- The design ZIP, credentials and environment files are not committed.
