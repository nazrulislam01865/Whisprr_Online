# Phase 5: Development roadmap

**Status:** approved by the owner on 2026-12-25

This phase turns the approved [requirements](../02-requirements/README.md) and [architecture](../04-system-architecture/README.md) into an ordered plan for building and launching Whisprr Online. Stage 2 started on 2026-12-26, before checkpoint GT-2 (D-33).

## The plan in brief

1. **Settle the decisions that block work:** legal advice, legal operator, domain, team and budget.
2. **Prove the risky parts first,** with seven prototypes. Stop or change direction if they fail.
3. **Build in four stages,** each ending with something people can use and test.
4. **Harden, review and launch gradually,** with an independent security review before the public release.

**The team is now one owner with Claude (D-32), so the estimate below no longer fits.** See [Team and estimates](team-and-estimates.md#one-owner-with-claude).

With three engineers, plus part-time design and testing, the plan takes **about 13 to 20 months**. This is a rough estimate that must be revised after the prototypes.

```mermaid
flowchart TB
  S0[0 Prepare] --> G1{GT-1} --> S1[1 Prototypes] --> G2{GT-2}
  G2 --> S2[2 Sign-up and first chats] --> S3[3 Web and recovery]
  S3 --> S4[4 People, groups, media] --> S5[5 Privacy, safety, settings]
  S5 --> G3{GT-3} --> S6[6 Hardening and review] --> G4{GT-4}
  G4 --> S7[7 Beta] --> G5{GT-5} --> L[Public launch]
```

## Documents

| Document | Contents |
|---|---|
| [Stages and gates](stages-and-gates.md) | What each stage delivers and what must be true to continue |
| [Work packages](work-packages.md) | All work, linked to requirements and user stories |
| [Team and estimates](team-and-estimates.md) | Roles, effort, duration and budget method |
| [Quality and launch](quality-and-launch.md) | Working standards, launch checklist and rollout |
| [Risks and decisions](risks-and-decisions.md) | Main delivery risks, ways to cut scope and actions for the owner |

## Is the blueprint ready to build from?

| Part | State |
|---|---|
| Requirements, architecture and work plan | Complete, with stated assumptions |
| Prototypes | PT-01 to PT-04 passed except on a real phone, which comes first in Stage 2 |
| Development | Stage 2 started (D-33). Real users wait for the legal answers |
| Launch date and total cost | Cannot be set until budget and team are known |
| Screen designs | 20 supplied screens exist; many others still need design |

The biggest unknowns are legal position, prototype results and team size. More documents will not settle them.
