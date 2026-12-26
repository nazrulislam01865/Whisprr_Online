# Rules and data

Rules that apply across features. Values marked **assumed** are proposals listed in [Assumptions](risks-and-questions.md#assumptions) for the owner to confirm.

## Accounts

| ID | Rule |
|---|---|
| BR-01 | One phone number belongs to one account, and one account has one active phone. |
| BR-02 | An SMS code lasts 5 minutes and can be entered wrongly 5 times. It can be resent after 60 seconds, up to 5 times an hour (assumed). |
| BR-03 | A username has 3 to 30 characters: lowercase letters, numbers and underscores, starting with a letter. It is unique regardless of case (assumed). |
| BR-04 | A username can be changed once every 14 days. The old name is held for 30 days before anyone else can take it (assumed). |
| BR-05 | A display name has 1 to 50 characters and need not be unique. A bio has up to 160 characters (both assumed). |
| BR-06 | Up to 4 browsers can be linked at once. A browser unused for 30 days is unlinked (assumed). |

## Contacts and visibility

| ID | Rule |
|---|---|
| BR-07 | "My contacts" means people the user has added, or who were matched from their phone contacts. |
| BR-08 | Visibility choices are Everyone, My contacts and Nobody. The default is My contacts. |
| BR-09 | Read receipts work both ways: a user who turns them off cannot see other people's. Delivery status still shows. |
| BR-10 | Last seen works both ways: a user who hides it from everyone cannot see other people's. |
| BR-11 | A blocked person cannot message the blocker or see their photo or last seen. They are not told they are blocked. In shared groups, messages from a blocked person are hidden. |
| BR-12 | A person's contact list is never shown to other users. |

## Messages

| State | Meaning | Shown as |
|---|---|---|
| Sending | On the device, not yet accepted by the server | Clock |
| Sent | Accepted by the server | One tick |
| Delivered | Reached at least one of the recipient's devices | Two ticks |
| Read | Opened by the recipient, with receipts on for both people | Two ticks in a distinct style |
| Failed | Not accepted after automatic retries | Warning with retry |

| ID | Rule |
|---|---|
| BR-13 | In a group, a message is delivered or read only when that is true for every current member who can report it. |
| BR-14 | Opening a chat on any device marks its visible messages as read on all of that user's devices. |
| BR-15 | Each state also has a text label for screen readers, so colour is never the only signal. |
| BR-16 | A message can be deleted for everyone within 24 hours of sending (assumed). It disappears at once from connected devices, leaving a "message deleted" note. Its encrypted copy leaves the server within a day, and backups within a further 30 days. |
| BR-17 | Deleting for everyone cannot remove copies that someone has saved, forwarded or captured. The app says so. |
| BR-18 | A text message holds up to 4,000 characters (assumed). |

## Attachments

| ID | Rule |
|---|---|
| BR-19 | One photo or file can be up to 25 MB (assumed). |
| BR-20 | A voice message can last up to 5 minutes (assumed). |
| BR-21 | Files that could run as programs trigger a warning before opening. |

## Groups

| ID | Rule |
|---|---|
| BR-22 | A group has up to 256 members, including the creator, and needs at least one other person to be created. |
| BR-23 | Only admins can add or remove people or change group details. |
| BR-24 | If the last admin leaves, the longest-standing member becomes admin. |
| BR-25 | If a person's settings prevent them being added, the admin is told only that the person cannot be added. |

## Data

End-to-end encryption hides message content from the server, but not every fact about its delivery. The privacy policy must explain this plainly.

| Data | Can the server read it? | Kept for |
|---|---|---|
| Message text, attachments and the emoji in reactions | No | Until deleted from the chat |
| Encrypted copy of message keys, for linked browsers and recovery | No | Until replaced, or the account is deleted. After starting fresh on a new phone, the old copy is kept for 30 days |
| Phone number, username, account status | Yes | Life of the account |
| Display name, bio, profile and group photos | To be decided in Phase 4 | Life of the account or group |
| Contact matching data | Limited, protected form; method to be decided in Phase 3 | Until matching is turned off |
| Contact list, block list, privacy settings | Yes, where needed to apply the rules | Life of the account |
| Chat membership, group names, and the sender, time and approximate size of each message | Yes | As long as the message or chat exists |
| That someone reacted to or read a message | Yes, unless read receipts are off | As long as the message exists |
| Linked devices and last activity | Yes | Until the device is removed |
| Reported messages | Yes, only what the reporter shares | 180 days after the case closes (assumed) |
| Security and staff action records | Yes | 12 months (assumed) |

| ID | Rule |
|---|---|
| BR-26 | Deleting an account signs out all devices at once and removes its profile, phone number, contacts and key backup within 30 days. Only records needed for safety or by law are kept (assumed). |
| BR-27 | Messages already sent to other people stay in their chats, on devices and in encrypted form on the server, shown as from a deleted account. |
| BR-28 | Message content, phone numbers, codes and passwords never appear in logs or analytics. |
| BR-29 | Encrypted messages and attachments stay on the server until they are deleted from the chat, so that linked devices and recovery can use them. |
