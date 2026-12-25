# Phase 1: Design investigation

**Status:** approved by the owner on 2026-12-25

This phase records what the supplied designs show, what they imply, and what they leave out. It does not set final requirements or choose technology; those belong to Phases 2 to 4.

## Summary

The designs give a clear visual direction and cover the main path through a phone chat app: sign-up, one-to-one and group messaging, calls and settings. They are not yet enough to build from. Three areas matter most:

1. **Android and web need design work.** Every screen is a phone layout with iPhone-style system bars. There is no wide layout, web sign-in or device management.
2. **Whole journeys are missing.** These include the People tab, profile editing, incoming calls, voice recording, blocking and reporting, logging out, and every empty, loading and error state.
3. **Some promises have no design behind them.** For example, sign-in says you can control who sees your number, but the Privacy screen has no such setting.

## Documents

| Document | Contents |
|---|---|
| [Screen inventory](screen-inventory.md) | What each of the 20 screens contains |
| [User flows](user-flows.md) | Navigation map and main journeys |
| [Design system](design-system.md) | Colours, type, spacing, components, accessibility measurements |
| [Feature inventory](feature-inventory.md) | Features shown, implied or absent |
| [Gaps and questions](gaps-and-questions.md) | Missing designs, contradictions, platform adaptation, open questions |

## Source material

| Item | Value |
|---|---|
| File | `Luma_-_Night_Edition_-_20_Screen_Images.zip` (supplied by the owner, not committed) |
| SHA-256 | `766fa5e7de09b81ab4025cd5606587f78cf0c079c74506e90391a98a4533c559` |
| Contents | 20 PNG images, 780 × 1688 pixels each |
| Assumed layout size | 390 × 844 at 2x scale |
| Not supplied | Editable design files, icon or font files, written specifications, light theme, other screen sizes |

## Method

Every screen was viewed at full resolution. Colours and contrast were sampled from image pixels. Sizes were measured in pixels and halved to give layout pixels (px).

The documents separate three levels of confidence:

- **Observed:** visible in an image, or measured from it.
- **Estimated:** calculated from an image, such as font size from letter height.
- **Inferred:** a reasonable reading of the design that the owner has not confirmed.

Static images cannot show animation, scrolling, or what happens after a tap. Navigation between screens is therefore inferred.

## Questions to answer first

These have the most effect on Phase 2. The [full list](gaps-and-questions.md#open-questions) has 16 questions.

- **Q-01:** Are voice and video calls part of the first release?
- **Q-02:** Must messages be end-to-end encrypted?
- **Q-03:** How do people sign in on the web?
- **Q-04:** Can one account be used on several devices, with full message history on each?
- **Q-05:** Is the first release for Bangladesh only?
