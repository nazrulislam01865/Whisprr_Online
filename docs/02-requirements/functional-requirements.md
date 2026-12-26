# Functional requirements

Requirements for the first release. Each describes behaviour that can be tested, not how it is built.

**Priority:** *Must* is needed to launch. *Should* is important, but the release could go ahead without it. *Could* is included only if time allows.

**Source** lists Phase 1 [features](../01-design-investigation/feature-inventory.md) or [gaps](../01-design-investigation/gaps-and-questions.md), or a decision (`D-`) from the [decision log](../README.md#decision-log). Limits and time periods are set in [Rules and data](rules-and-data.md).

## Accounts and profile

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-ACC-01 | A person can sign up or sign in on Android with a mobile number. Bangladeshi numbers are accepted at launch. | Must | F-01, D-12 |
| FR-ACC-02 | The app verifies the number with a six-digit SMS code, and lets the person resend it or change the number. | Must | F-02, G-14 |
| FR-ACC-03 | Invalid numbers, wrong or expired codes and too many attempts each show a clear message and next step. | Must | F-01, F-02, G-14 |
| FR-ACC-04 | A new user must set a display name and may add a photo. | Must | F-03 |
| FR-ACC-05 | A new user chooses a unique username, and is told at once if it is unavailable or invalid. | Must | F-04, G-20 |
| FR-ACC-06 | A user can view and edit their name, photo, bio and username. | Must | F-05, G-02 |
| FR-ACC-07 | A user can log out of the phone, after a warning about messages that are not backed up. | Must | F-07, G-09 |
| FR-ACC-08 | A user can delete their account from the app, after confirming what will be removed. | Must | F-07, G-09 |
| FR-ACC-09 | A person can request account deletion on the web without the app. | Must | F-07 |
| FR-ACC-10 | A returning user on a new phone signs in by SMS code and keeps the same account. The previous phone is signed out. Linked browsers stay signed in, and the new phone shows them with one button to remove them all. | Must | F-01 |
| FR-ACC-11 | A user can change their phone number and keep their account and chats. | Should | G-09 |
| FR-ACC-12 | A user can set a PIN that is required, along with the SMS code, to register their number on a new phone. | Should | F-02 |
| FR-ACC-13 | Phone numbers are handled in international format, so countries can be added without changing existing accounts. | Must | F-06, D-12 |

## Web and linked devices

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-DEV-01 | A signed-in Android user can link a browser by scanning a QR code shown on the web app. | Must | F-08, G-11, D-08 |
| FR-DEV-02 | The QR code expires and refreshes automatically, and works once only. | Must | F-08 |
| FR-DEV-03 | The phone asks the user to confirm before linking, and asks for the phone's screen lock if one is set. | Must | F-08 |
| FR-DEV-04 | After linking, the browser loads the full message history from encrypted server storage, unlocked by keys passed securely from the phone. | Must | F-08, D-09, D-15 |
| FR-DEV-05 | The browser shows loading progress, can be used for new messages meanwhile, and resumes after an interruption. | Must | F-08, D-09 |
| FR-DEV-06 | Once linked, the browser sends and receives messages even when the phone is offline. | Must | F-08 |
| FR-DEV-07 | Messages, read status, chat changes and shared settings stay in step across a user's devices. | Must | F-08 |
| FR-DEV-08 | A user can see all linked devices, with name and last activity, and remove any of them. | Must | F-08, G-11 |
| FR-DEV-09 | A removed browser loses access and deletes its locally stored messages the next time it connects. | Must | F-08 |
| FR-DEV-10 | The phone notifies the user whenever a new device is linked. | Must | F-08 |
| FR-DEV-11 | A user can log out from the browser itself. | Must | F-07, F-08 |

## Chat list and search

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-CHT-01 | The Chats screen lists conversations by latest activity, with name, photo, preview, time and unread count. | Must | F-09 |
| FR-CHT-02 | The preview always reflects the latest message, including photo, file and voice message types. | Must | F-09 |
| FR-CHT-03 | A user can filter chats by All, Unread and Groups. | Must | F-10 |
| FR-CHT-04 | A user can pin and unpin chats. Pinned chats appear once, above the others. | Should | F-11, G-23 |
| FR-CHT-05 | A user can search chats and people by name. | Must | F-12 |
| FR-CHT-06 | A user can search the full text of their messages on Android. | Should | F-13 |
| FR-CHT-07 | A user can delete a chat from their own devices. | Must | F-14, G-23 |
| FR-CHT-08 | A user can mute a chat for a set time or until they unmute it. | Should | F-14, G-22 |
| FR-CHT-09 | A user can archive and unarchive a chat. | Could | F-14, G-23 |
| FR-CHT-10 | Lists and search show helpful empty, loading, error and "no results" states. | Must | F-09, F-12, G-13 |
| FR-CHT-11 | Each chat has a menu leading to its profile or group info and to the mute, delete, block and report actions that are available. | Must | G-06 |

## Messages

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-MSG-01 | A user can exchange text and emoji in one-to-one chats. | Must | F-15 |
| FR-MSG-02 | A user can exchange text and emoji in group chats. | Must | F-16 |
| FR-MSG-03 | Message text, attachments and the emoji in reactions are end-to-end encrypted in every chat. The server can still see that a reaction was made. | Must | F-15, F-16, D-07 |
| FR-MSG-04 | Each sent message shows its state: sending, sent, delivered, read or failed. | Must | F-21, G-16 |
| FR-MSG-05 | Messages written offline are queued and sent in order when the connection returns. | Must | G-13, G-16 |
| FR-MSG-06 | A failed message can be retried or deleted, and retrying never creates a duplicate. | Must | G-16 |
| FR-MSG-07 | A user can add, change and remove one emoji reaction per message. | Must | F-20, G-07 |
| FR-MSG-08 | A user can copy message text. | Must | F-23, G-07 |
| FR-MSG-09 | A user can delete a message for themselves. | Must | F-23, G-07 |
| FR-MSG-10 | A user can delete their own message for everyone within a time limit. | Should | F-23, G-07 |
| FR-MSG-11 | A user can reply to a specific message, with the original quoted. | Should | F-23, G-07 |
| FR-MSG-12 | A user can forward a message to another chat. | Could | F-23, G-07 |
| FR-MSG-13 | Messages are grouped by date, with sender names shown only in group chats. | Must | F-15, F-16 |
| FR-MSG-14 | A chat shows "Active now" or last seen when the other person's privacy settings allow it. | Should | F-22 |
| FR-MSG-15 | A user can compare a security code with a contact to confirm that their chat is secure. | Should | D-07 |
| FR-MSG-16 | A chat shows a notice when a contact's security code changes. | Must | D-07 |

## Attachments and voice messages

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-ATT-01 | A user can send photos from the gallery or camera on Android, and from files on the web. | Must | F-17, F-18 |
| FR-ATT-02 | A user can preview a photo or file and add a caption before sending. | Must | F-18, G-17 |
| FR-ATT-03 | A user can send and download files within the size limit. | Must | F-18 |
| FR-ATT-04 | Uploads and downloads show progress and can be cancelled or retried. | Must | F-18, G-17 |
| FR-ATT-05 | A user can open a photo full screen, zoom and save it. | Must | F-17, G-17 |
| FR-ATT-06 | A user can record, review, cancel and send a voice message. | Should | F-19, G-05 |
| FR-ATT-07 | A user can play, pause and move through a voice message. | Should | F-19, G-05 |
| FR-ATT-08 | A group has a gallery of the photos shared in it, grouped by month. | Should | F-31 |
| FR-ATT-09 | The gallery also lists shared files and links. | Could | F-32 |
| FR-ATT-10 | Location data is removed from photos before sending. | Must | F-17 |

## People

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-PPL-01 | The People tab lists the user's contacts on Whisprr Online and opens a chat or profile. | Must | F-25, G-01 |
| FR-PPL-02 | A user can choose to match phone contacts. The app explains why before asking, and works fully if refused. | Must | F-26, G-15, G-19, D-11 |
| FR-PPL-03 | A user can find a person by exact username. | Must | F-04, F-12, D-11 |
| FR-PPL-04 | A user can add or remove a person from their contacts without using the phone's address book. | Must | F-25, D-11 |
| FR-PPL-05 | A user can invite someone who has not joined, by sharing a link. | Should | F-26, G-19 |
| FR-PPL-06 | A user can view another person's profile, limited by that person's privacy settings. | Must | F-05, G-02 |
| FR-PPL-07 | A user can turn contact matching off and delete the contact data uploaded for it. | Must | F-26, D-11 |

## Groups

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-GRP-01 | A user can create a named group, optionally with a photo, and becomes its admin. | Must | F-27, F-30 |
| FR-GRP-02 | A group supports up to the member limit, with a clear message when it is full. | Must | F-27 |
| FR-GRP-03 | Members can view group details and the member list. | Must | F-28 |
| FR-GRP-04 | Admins can add people, subject to each person's group invitation setting. | Must | F-29, G-18 |
| FR-GRP-05 | Admins can rename the group, change its photo and remove members. | Must | F-33, G-18 |
| FR-GRP-06 | Admins can give or remove the admin role. | Should | F-30, G-18 |
| FR-GRP-07 | A member can leave a group at any time. | Must | F-33, G-18 |
| FR-GRP-08 | A person who has left or been removed cannot read later messages. | Must | F-33, D-07 |
| FR-GRP-09 | A new member cannot read messages sent before they joined, and is told so. | Must | F-29, D-07 |
| FR-GRP-10 | Membership and detail changes appear in the chat as notices. | Must | F-28 |

## Privacy and safety

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-PRV-01 | A user can choose who sees their last seen and profile photo. | Must | F-40, G-26 |
| FR-PRV-02 | A user can choose who sees their phone number. | Must | F-41, G-24 |
| FR-PRV-03 | A user can turn read receipts on or off. | Must | F-42 |
| FR-PRV-04 | A user can choose who can add them to groups. | Must | F-43, G-26 |
| FR-PRV-05 | A user can block and unblock a person, and see a list of blocked people. | Must | F-49, G-08 |
| FR-PRV-06 | A first message from someone who is not a contact arrives as a request to accept, block or report. It shows the sender's name and username, and the message only after accepting. | Must | F-49, G-08 |
| FR-PRV-07 | A user can report a person, message or group. The app shows exactly what will be shared before sending. | Must | F-49, G-08 |
| FR-PRV-08 | Authorised staff can review reports and warn, suspend or ban accounts. Every action is recorded. | Must | F-49 |
| FR-PRV-09 | Staff can never read messages that a user has not reported. | Must | D-07 |
| FR-PRV-10 | A suspended user is told why and how to appeal. | Should | F-49 |
| FR-PRV-11 | The service publishes its child safety standards and names a contact for child safety concerns. | Must | D-16 |

## Backup and recovery

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-BAK-01 | A user can turn on recovery. A recovery key can then open the encrypted copy of their message keys on a new phone. | Must | D-10, D-16, D-25 |
| FR-BAK-02 | Before finishing, the app explains that nobody can replace a lost recovery key, helps the user save it, and checks that they have. | Must | D-10, D-16 |
| FR-BAK-03 | Message keys are always copied to the server in encrypted form, and only the user's own devices can open them. The app shows whether this copy and recovery are working. | Must | D-10, D-16, D-25 |
| FR-BAK-05 | On a new phone, a user can recover their messages and attachments after verifying their number and entering the recovery key. If they start fresh instead, the key can still restore old messages for 30 days. The app asks for the key straight after the number is verified, and explains that messages sent while no phone was working may stay locked. For users with recovery on, a stand-by device on the server normally prevents this. | Must | D-10, D-16, D-28, D-30, D-31 |
| FR-BAK-06 | A wrong key, interrupted recovery or missing backup shows a clear next step and never damages the stored data. | Must | D-10 |
| FR-BAK-07 | A user who still has a signed-in device can replace the recovery key, and the old one stops working. | Must | D-10, D-16 |
| FR-BAK-08 | A user can turn recovery off. The recovery key stops working, and its data is deleted from the server. The encrypted copy of message keys stays, so that linked browsers can still show history. | Must | D-10, D-25 |

FR-BAK-04 (Wi-Fi only backup) was withdrawn in Phase 3 because key backups are very small.

## Notifications

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-NOT-01 | Android shows notifications for new messages, and tapping one opens the chat. | Must | F-46, G-22 |
| FR-NOT-02 | The web app can show browser notifications if the user allows them. | Should | F-46 |
| FR-NOT-03 | A user can turn direct message, group message and reaction notifications on or off. | Must | F-45 |
| FR-NOT-04 | A user can choose whether notifications show message text. The default is off. | Must | F-45 |
| FR-NOT-05 | A user can control in-app sounds and the app icon badge on each device, where the device supports them. | Should | F-45 |
| FR-NOT-06 | Message text is never sent in readable form through a notification service. | Must | F-46, D-07 |
| FR-NOT-07 | The app explains the benefit before asking for notification permission. | Must | F-46, G-15 |

## Appearance, help and language

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-SET-01 | The app offers the dark theme shown in the designs. | Must | F-47 |
| FR-SET-02 | A user can choose light, dark or system theme. | Should | F-47, G-12 |
| FR-SET-03 | A user can choose a chat accent colour. | Could | F-48, G-12 |
| FR-SET-04 | Terms, privacy policy and help are available before sign-up and in Settings. | Must | F-50, G-21 |
| FR-SET-05 | The interface launches in English, with all text ready for translation. | Must | D-12 |
| FR-SET-06 | Bangla text can be typed, displayed, searched and used in names. | Must | D-12 |
| FR-SET-07 | Web layouts suit laptop and tablet widths, with the chat list beside the open chat. | Must | G-10, D-02 |

## Permissions

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FR-PER-01 | The app asks for each permission only when the related feature is first used. | Must | G-15 |
| FR-PER-02 | Refusing a permission disables only the related feature and explains how to allow it later. | Must | G-15 |
