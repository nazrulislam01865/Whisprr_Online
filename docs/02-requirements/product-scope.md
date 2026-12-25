# Product scope

## Purpose

Whisprr Online is a private chat app for friends, families and small groups. It launches in Bangladesh on Android, with a linked web app for use on a computer.

## Goals for the first release

1. People can sign up with a phone number and start chatting with someone they know within a few minutes.
2. Messages are readable only by the people in the chat.
3. A linked browser shows the same chats and full history as the phone.
4. Someone who loses their phone can recover their messages if they turned on recovery and still have their recovery key.
5. The product can expand to other countries and languages without a rebuild.

Proposed measures are sign-up completion, share of new users who send a message on their first day, users returning after 7 and 30 days, message delivery success, and crash-free use. Targets need the owner's input (Q-08). Measurement must not collect message content.

## Users

| User | Needs |
|---|---|
| New user | A quick sign-up, a clear way to find friends |
| Everyday chatter | Fast, reliable one-to-one and group messages on ordinary phones and variable networks |
| Computer user | The same chats in a browser, with a keyboard |
| Group admin | Simple control over who is in a group |
| Privacy-conscious user | Clear control over visibility, contact and linked devices |
| Support and safety staff | Tools to handle abuse reports without reading private chats |

## In the first release

- Android app and linked web app
- Phone sign-up, profile and username
- One-to-one and group chats, end-to-end encrypted
- Text, photos, files, voice messages and reactions
- Contact matching, username search and invitations
- Full history on linked browsers, and message recovery with a recovery key
- Privacy, blocking, reporting, notifications and appearance settings
- Basic staff tools for abuse reports

## Planned for later

| ID | Item | Phase 1 features |
|---|---|---|
| L-01 | One-to-one voice and video calls, and switching between them | F-35, F-36, F-37, F-39 |
| L-02 | Group calls | F-38 |
| L-03 | Call history | F-34 |
| L-04 | Silence unknown callers | F-44 |
| L-05 | Editing sent messages | F-23 |
| L-06 | Typing indicator and per-person group read details | F-24 |
| L-07 | Video messages with in-app playback | None |
| L-08 | iOS app, or another way to join without Android | None |
| L-09 | Launch in further countries and languages | F-06 |
| L-10 | Full-text message search on the web | F-13 |

## Not planned

- Public channels, advertising, payments, bots and stories
- Reading private messages on the server for any purpose
- The "Explore the demo" mode from the design files (assumption AS-14)

## Effect on the designs

| Change | Screens |
|---|---|
| Hide the Calls tab, leaving Chats, People and Settings | 05, 14, 17 |
| Hide video call buttons | 07, 08, 09 |
| Hold back the call screens | 14, 15, 16 |
| Hide "Silence unknown callers" | 18 |
| Add username setup | 04 |
| Add phone number visibility | 18 |
| Add new screens for linked devices, QR linking, recovery and safety checks | New |
