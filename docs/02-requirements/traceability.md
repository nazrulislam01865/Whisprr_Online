# Traceability

This shows that every Phase 1 finding has an outcome. "L-" items are [planned for later](product-scope.md#planned-for-later). "Design fix" means the screen needs correcting, but no product requirement is involved.

## Features

| Feature | Description | Requirements | Later |
|---|---|---|---|
| F-01 | Sign up with a phone number | FR-ACC-01, FR-ACC-03, FR-ACC-10 | None |
| F-02 | Verify with a six-digit SMS code | FR-ACC-02, FR-ACC-03, FR-ACC-12 | None |
| F-03 | Set a display name and optional photo | FR-ACC-04 | None |
| F-04 | Username | FR-ACC-05, FR-PPL-03 | None |
| F-05 | Edit profile and bio | FR-ACC-06, FR-PPL-06 | None |
| F-06 | Choose a country code | FR-ACC-13 | L-09 |
| F-07 | Log out and delete account | FR-ACC-07, FR-ACC-08, FR-ACC-09, FR-DEV-11 | None |
| F-08 | Web sign-in and linked devices | FR-DEV-01, FR-DEV-02, FR-DEV-03, FR-DEV-04, FR-DEV-05, FR-DEV-06, FR-DEV-07, FR-DEV-08, FR-DEV-09, FR-DEV-10, FR-DEV-11 | None |
| F-09 | Conversation list with previews and unread counts | FR-CHT-01, FR-CHT-02, FR-CHT-10 | None |
| F-10 | Filter by unread or groups | FR-CHT-03 | None |
| F-11 | Pinned conversation | FR-CHT-04 | None |
| F-12 | Search people and conversations | FR-CHT-05, FR-CHT-10, FR-PPL-03 | None |
| F-13 | Search full message text | FR-CHT-06 | None |
| F-14 | Archive, mute or delete a conversation | FR-CHT-07, FR-CHT-08, FR-CHT-09 | None |
| F-15 | One-to-one text messages | FR-MSG-01, FR-MSG-03, FR-MSG-13 | None |
| F-16 | Group text messages | FR-MSG-02, FR-MSG-03, FR-MSG-13 | None |
| F-17 | Image messages | FR-ATT-01, FR-ATT-05, FR-ATT-10 | None |
| F-18 | Send from photos, camera or files | FR-ATT-01, FR-ATT-02, FR-ATT-03, FR-ATT-04 | None |
| F-19 | Voice messages | FR-ATT-06, FR-ATT-07 | None |
| F-20 | Emoji reactions | FR-MSG-07 | None |
| F-21 | Delivery and read status | FR-MSG-04 | None |
| F-22 | Online status and last seen | FR-MSG-14 | None |
| F-23 | Reply, edit, delete, forward or copy a message | FR-MSG-08, FR-MSG-09, FR-MSG-10, FR-MSG-11, FR-MSG-12 | L-05 |
| F-24 | Typing indicator | None | L-06 |
| F-25 | People list | FR-PPL-01, FR-PPL-04 | None |
| F-26 | Find friends by phone number | FR-PPL-02, FR-PPL-05, FR-PPL-07 | None |
| F-27 | Create a group of up to 256 people | FR-GRP-01, FR-GRP-02 | None |
| F-28 | View group details and members | FR-GRP-03, FR-GRP-10 | None |
| F-29 | Add people to a group | FR-GRP-04, FR-GRP-09 | None |
| F-30 | Group admin role | FR-GRP-01, FR-GRP-06 | None |
| F-31 | Shared photos | FR-ATT-08 | None |
| F-32 | Shared files and links | FR-ATT-09 | None |
| F-33 | Leave, rename or remove members from a group | FR-GRP-05, FR-GRP-07, FR-GRP-08 | None |
| F-34 | Call history with a missed filter | None | L-03 |
| F-35 | One-to-one voice call | None | L-01 |
| F-36 | One-to-one video call | None | L-01 |
| F-37 | Switch between voice and video | None | L-01 |
| F-38 | Group video call | None | L-02 |
| F-39 | Receive, answer and decline calls | None | L-01 |
| F-40 | Control who sees last seen and profile photo | FR-PRV-01 | None |
| F-41 | Control who sees the phone number | FR-PRV-02 | None |
| F-42 | Turn read receipts on or off | FR-PRV-03 | None |
| F-43 | Control who can add you to groups | FR-PRV-04 | None |
| F-44 | Silence unknown callers | None | L-04 |
| F-45 | Notification preferences | FR-NOT-03, FR-NOT-04, FR-NOT-05 | None |
| F-46 | Message and call notifications | FR-NOT-01, FR-NOT-02, FR-NOT-06, FR-NOT-07 | None |
| F-47 | Dark, light and system themes | FR-SET-01, FR-SET-02 | None |
| F-48 | Chat accent colour | FR-SET-03 | None |
| F-49 | Block and report | FR-PRV-05, FR-PRV-06, FR-PRV-07, FR-PRV-08, FR-PRV-10 | None |
| F-50 | Help, terms and privacy policy | FR-SET-04 | None |

## Missing designs

Each still needs a screen design; the requirements say what it must support.

| Gap | Outcome |
|---|---|
| G-01 | FR-PPL-01 |
| G-02 | FR-ACC-06, FR-PPL-06 |
| G-03 | L-01 |
| G-04 | L-02 |
| G-05 | FR-ATT-06, FR-ATT-07 |
| G-06 | FR-CHT-11 |
| G-07 | FR-MSG-07, FR-MSG-08, FR-MSG-09, FR-MSG-10, FR-MSG-11, FR-MSG-12 |
| G-08 | FR-PRV-05, FR-PRV-06, FR-PRV-07 |
| G-09 | FR-ACC-07, FR-ACC-08, FR-ACC-11 |
| G-10 | FR-SET-07 |
| G-11 | FR-DEV-01, FR-DEV-08 |
| G-12 | FR-SET-02, FR-SET-03 |
| G-13 | FR-CHT-10, FR-MSG-05 |
| G-14 | FR-ACC-02, FR-ACC-03 |
| G-15 | FR-PPL-02, FR-NOT-07, FR-PER-01, FR-PER-02 |
| G-16 | FR-MSG-04, FR-MSG-05, FR-MSG-06 |
| G-17 | FR-ATT-02, FR-ATT-04, FR-ATT-05 |
| G-18 | FR-GRP-04, FR-GRP-05, FR-GRP-06, FR-GRP-07 |
| G-19 | FR-PPL-02, FR-PPL-05 |
| G-20 | FR-ACC-05 |
| G-21 | FR-SET-04 |
| G-22 | FR-CHT-08, FR-NOT-01 |
| G-23 | FR-CHT-04, FR-CHT-07, FR-CHT-09 |
| G-24 | FR-PRV-02 |
| G-25 | L-06 |
| G-26 | FR-PRV-01, FR-PRV-04 |
| G-27 | L-01 |

## Contradictions

| Issue | Outcome |
|---|---|
| I-01 | FR-GRP-03, US-15 |
| I-02 | FR-CHT-02 |
| I-03 | BR-14 |
| I-04 | FR-ACC-03, US-01 |
| I-05 | Design fix |
| I-06 | FR-ACC-05 |
| I-07 | FR-PRV-02 |
| I-08 | L-01 |
| I-09 | L-01 |
| I-10 | Design fix |
| I-11 | Design fix |
| I-12 | FR-MSG-13; design fix |
| I-13 | Design fix |
| I-14 | Design fix |
| I-15 | Design fix |
| I-16 | FR-CHT-04 |
| I-17 | Design fix |
| I-18 | Design fix |
| I-19 | FR-CHT-06 |
| I-20 | FR-MSG-13 |
| I-21 | Design fix |
| I-22 | Design fix |

## Promises made in the interface

| Statement | Screen | Kept by |
|---|---|---|
| "You can control who sees it in Settings." (phone number) | 02 | FR-PRV-02 |
| "Your contact list isn't shared with other people." | 10 | BR-12, FR-PPL-07 |
| "Only people added to this group can see it." | 11 | FR-MSG-03, FR-GRP-08, NFR-SEC-01 |
| "Only this group's shared items appear here." | 13 | FR-ATT-08 |
