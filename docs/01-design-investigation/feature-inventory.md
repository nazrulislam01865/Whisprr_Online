# Feature inventory

This lists features found in the designs. It is evidence for Phase 2, not an agreed scope.

- **Shown:** visible in a screen, even if some states are missing.
- **Implied:** mentioned or required by something shown, but not designed.
- **Absent:** not in the designs, but normally expected in a chat product. Listed for a decision, not as a commitment.

`G-` and `I-` IDs refer to [Gaps and questions](gaps-and-questions.md).

## Account and profile

| ID | Feature | Status | Screens | Related |
|---|---|---|---|---|
| F-01 | Sign up with a phone number | Shown | 02 | G-14, I-04 |
| F-02 | Verify with a six-digit SMS code | Shown | 03 | G-14 |
| F-03 | Set a display name and optional photo | Shown | 04 | G-02 |
| F-04 | Username | Implied | 10, 11, 17 | G-20, I-06 |
| F-05 | Edit profile and bio | Implied | 04, 17 | G-02 |
| F-06 | Choose a country code | Implied | 02 | G-14 |
| F-07 | Log out and delete account | Absent | None | G-09 |
| F-08 | Web sign-in and linked devices | Absent | None | G-11 |

## Conversations

| ID | Feature | Status | Screens | Related |
|---|---|---|---|---|
| F-09 | Conversation list with previews and unread counts | Shown | 05 | I-02, I-03 |
| F-10 | Filter by unread or groups | Shown | 05 | None |
| F-11 | Pinned conversation | Shown | 05 | G-23, I-16 |
| F-12 | Search people and conversations | Shown | 05, 06, 10 | None |
| F-13 | Search full message text | Implied | 05, 06 | I-19 |
| F-14 | Archive, mute or delete a conversation | Absent | None | G-22, G-23 |

## Messaging

| ID | Feature | Status | Screens | Related |
|---|---|---|---|---|
| F-15 | One-to-one text messages | Shown | 07 | None |
| F-16 | Group text messages | Shown | 08 | None |
| F-17 | Image messages | Shown | 08 | G-17 |
| F-18 | Send from photos, camera or files | Shown | 09 | G-15, G-17 |
| F-19 | Voice messages | Implied | 05, 07, 08 | G-05 |
| F-20 | Emoji reactions | Shown | 08, 19 | G-07 |
| F-21 | Delivery and read status | Shown | 07, 08, 18 | G-16 |
| F-22 | Online status and last seen | Shown | 07, 18 | None |
| F-23 | Reply, edit, delete, forward or copy a message | Absent | None | G-07 |
| F-24 | Typing indicator | Absent | None | G-25 |

## People and groups

| ID | Feature | Status | Screens | Related |
|---|---|---|---|---|
| F-25 | People list | Implied | 05, 10 | G-01 |
| F-26 | Find friends by phone number | Implied | 02 | G-19 |
| F-27 | Create a group of up to 256 people | Shown | 10, 11 | None |
| F-28 | View group details and members | Shown | 12 | I-01 |
| F-29 | Add people to a group | Shown | 12 | G-18 |
| F-30 | Group admin role | Shown | 12 | G-18 |
| F-31 | Shared photos | Shown | 12, 13 | G-17 |
| F-32 | Shared files and links | Implied | 13 | G-17 |
| F-33 | Leave, rename or remove members from a group | Absent | None | G-18 |

## Calls

| ID | Feature | Status | Screens | Related |
|---|---|---|---|---|
| F-34 | Call history with a missed filter | Shown | 14 | None |
| F-35 | One-to-one voice call | Shown | 15 | G-03, I-08 |
| F-36 | One-to-one video call | Shown | 16 | G-03, I-09 |
| F-37 | Switch between voice and video | Implied | 15, 16 | I-09 |
| F-38 | Group video call | Implied | 08, 14 | G-04 |
| F-39 | Receive, answer and decline calls | Implied | 14, 18 | G-03 |

## Settings, privacy and safety

| ID | Feature | Status | Screens | Related |
|---|---|---|---|---|
| F-40 | Control who sees last seen and profile photo | Shown | 18 | G-26 |
| F-41 | Control who sees the phone number | Implied | 02 | G-24, I-07 |
| F-42 | Turn read receipts on or off | Shown | 18 | None |
| F-43 | Control who can add you to groups | Shown | 18 | G-26 |
| F-44 | Silence unknown callers | Shown | 18 | None |
| F-45 | Notification preferences | Shown | 19 | G-22 |
| F-46 | Message and call notifications | Implied | 19 | G-15, G-22 |
| F-47 | Dark, light and system themes | Shown | 20 | G-12 |
| F-48 | Chat accent colour | Shown | 20 | G-12 |
| F-49 | Block and report | Absent | None | G-08 |
| F-50 | Help, terms and privacy policy | Absent | None | G-21 |

## Totals

| Status | Count |
|---|---|
| Shown | 29 |
| Implied | 13 |
| Absent | 8 |
| **Total** | **50** |

## Promises made in the interface

These statements would become commitments if kept. Phase 2 must turn each into a requirement or change the wording.

| Statement | Screen |
|---|---|
| "You can control who sees it in Settings." (phone number) | 02 |
| "Your contact list isn't shared with other people." | 10 |
| "Only people added to this group can see it." | 11 |
| "Only this group's shared items appear here." | 13 |

The designs do not mention encryption anywhere (Q-02).
