# Phase 2: Requirements engineering

**Status:** approved by the owner on 2026-12-25, and updated the same day with the [changes accepted in Phase 3](../03-technical-research/impact-and-prototypes.md#requirement-changes)

This phase turns the [Phase 1 findings](../01-design-investigation/README.md) and the owner's decisions into testable requirements. It does not choose technology; that belongs to Phases 3 and 4.

## Summary

The first release is a private messaging app for Bangladesh: an Android app and a linked web app, with end-to-end encrypted one-to-one and group chats. Calls follow in a later release.

| Item | Count |
|---|---|
| Functional requirements | 112: 90 Must, 18 Should, 4 Could |
| Quality requirements | 41 |
| User stories | 22 |

Leaving out calls saves considerable work, but encryption, full web history and encrypted backup are among the hardest parts of a chat app to build. They are the main risk to the schedule (R-01), so Phase 3 should examine them first.

## Documents

| Document | Contents |
|---|---|
| [Product scope](product-scope.md) | Goals, users, and what is in the first release or later |
| [Functional requirements](functional-requirements.md) | What the product must do |
| [User stories](user-stories.md) | Main journeys with acceptance criteria |
| [Quality requirements](quality-requirements.md) | Security, privacy, performance, reliability, accessibility |
| [Rules and data](rules-and-data.md) | Limits, message states, permissions and data retention |
| [Traceability](traceability.md) | How Phase 1 findings map to requirements |
| [Risks and questions](risks-and-questions.md) | Risks, assumptions and open questions |

## Decisions behind this phase

| ID | Decision |
|---|---|
| D-06 | No calls in the first release |
| D-07 | End-to-end encryption from launch |
| D-08 | Web sign-in by scanning a QR code from the Android app |
| D-09 | Full message history on linked browsers |
| D-10 | Encrypted backup at launch; since D-16, this protects message keys with a recovery key |
| D-11 | People are found by optional contact matching and by username |
| D-12 | Bangladesh first, with later expansion planned for |

## What to review

1. The [first release scope](product-scope.md#in-the-first-release) and [later items](product-scope.md#planned-for-later).
2. The [assumptions](risks-and-questions.md#assumptions), which stand unless you change them.
3. The [open questions](risks-and-questions.md#questions-still-open), especially Q-08 and Q-17, which are needed for Phase 3.
