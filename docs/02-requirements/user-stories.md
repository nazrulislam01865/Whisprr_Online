# User stories

The main journeys, with acceptance criteria that testers can check. Limits come from [Rules and data](rules-and-data.md).

## Getting started

### US-01 Sign up

As a new user, I want to join with my phone number, so that friends can find me.

**Requirements:** FR-ACC-01, FR-ACC-02, FR-ACC-03, FR-ACC-04, FR-ACC-05, FR-ACC-13, FR-SET-04

- Given a valid Bangladeshi number, when I continue, then I receive a six-digit code.
- Given a number of the wrong length, when I continue, then I see what is wrong and no SMS is sent.
- Given a wrong code, when I submit it, then I see an error and can try again until the limit.
- Given an expired code, when I submit it, then I am offered a new one.
- Given a username that is taken, when I enter it, then I am told before I continue.
- Given I have finished, then I see the Chats screen with a helpful empty state.

### US-02 Move to a new phone

As a returning user, I want to keep my account on a new phone.

**Requirements:** FR-ACC-10, FR-ACC-12, FR-BAK-05, FR-BAK-06, FR-MSG-16

- Given my number is verified, then I keep my profile, contacts and groups, and my old phone is signed out.
- Given I had linked browsers, then the new phone lists them, and I can remove them all in one step.
- Given I set a PIN, when I verify by SMS, then I must also enter the PIN.
- Given I turned on recovery, when I enter the correct recovery key, then my messages are restored.
- Given I did not turn on recovery or lost the key, then I can carry on without old messages, after a clear explanation.
- Given recovery was on and no phone or browser of mine was working for a while, when I enter the recovery key, then messages from that time normally open too.
- Given some messages from that time stay locked, when I recover, then I am told why.
- Given I turn on recovery, then I am told that a linked browser also protects me from this.
- Given I started fresh, when I find my recovery key within 30 days, then I can still restore my old messages.
- Given I start using the new phone, then my contacts see that my security code changed.

### US-03 Manage my account

As a user, I want to edit, leave or remove my account.

**Requirements:** FR-ACC-06, FR-ACC-07, FR-ACC-08, FR-ACC-09, FR-ACC-11

- Given I change my name or photo, then people allowed to see it see the new version.
- Given unsaved messages and no backup, when I log out, then I am warned first.
- Given I delete my account, then all devices are signed out at once and I am told when my data will be gone.
- Given I no longer have the app, then I can request deletion on the web after verifying my number.

## Web

### US-04 Link a browser

As a computer user, I want to link my browser by scanning a code, so that I can chat with a keyboard.

**Requirements:** FR-DEV-01, FR-DEV-02, FR-DEV-03, FR-DEV-10

- Given a fresh code, when I scan it and confirm on my phone, then the browser is linked.
- Given an expired or used code, when I scan it, then linking is refused and a new code is shown.
- Given I do not confirm on the phone, then nothing is linked.
- Given I already have the maximum number of browsers, then I am asked to remove one.

### US-05 See my full history on the web

As a computer user, I want all my earlier messages in the browser.

**Requirements:** FR-DEV-04, FR-DEV-05, FR-DEV-06, FR-DEV-07

- Given a newly linked browser, then my history loads, newest first, and I can see progress.
- Given history is still loading, then I can still send and receive new messages.
- Given the connection drops, when it returns, then loading resumes without starting again.
- Given the browser lacks space, then older messages load only when I need them.
- Given my phone is off, when I open the linked browser, then I can still use it.

### US-06 Control my devices

As a user, I want to see and remove linked devices.

**Requirements:** FR-DEV-08, FR-DEV-09, FR-DEV-11

- Given a linked browser, then its name and last activity appear on my phone.
- Given I remove a browser, then it can no longer send or receive, and it clears its messages when it next connects.
- Given I log out in the browser, then its local messages are deleted.

## Messaging

### US-07 Send a message

As a user, I want to send messages reliably, even on a poor connection.

**Requirements:** FR-MSG-01, FR-MSG-03, FR-MSG-04, FR-MSG-05, FR-MSG-06, FR-MSG-13

- Given I am online, when I send, then the message appears at once and moves through sent, delivered and read.
- Given I am offline, when I send, then the message waits and goes when I reconnect.
- Given sending fails, then I can retry or delete it, and the other person never receives it twice.
- Given either of us has read receipts off, then the message stops at delivered.

### US-08 React, reply and manage messages

As a user, I want to respond to and manage individual messages.

**Requirements:** FR-MSG-07, FR-MSG-08, FR-MSG-09, FR-MSG-10, FR-MSG-11, FR-MSG-12

- Given a message, when I choose a second emoji, then it replaces my first.
- Given my message is within the time limit, when I delete it for everyone, then a "message deleted" note replaces it.
- Given the time limit has passed, then only deleting for myself is offered.
- Given a reply, when I tap the quoted text, then I go to the original message if I still have it.

### US-09 Send photos and files

As a user, I want to share photos and files.

**Requirements:** FR-ATT-01, FR-ATT-02, FR-ATT-03, FR-ATT-04, FR-ATT-05, FR-ATT-10, FR-PER-01, FR-PER-02

- Given I choose a photo, then I can preview it and add a caption before sending.
- Given a file over the limit, then I am told the limit before any upload starts.
- Given an interrupted upload, then I can retry it.
- Given I refuse camera access, then I can still send from my gallery or files.
- Given a photo containing location data, when it is received, then the location is not included.

### US-10 Send a voice message

As a user, I want to send my voice when typing is awkward.

**Requirements:** FR-ATT-06, FR-ATT-07

- Given microphone access, when I record, then I see the length and can cancel, listen or send.
- Given I reach the time limit, then recording stops and I can still send it.
- Given a received voice message, then I can play, pause and move through it.

### US-11 Find a chat or message

As a user, I want to find conversations quickly.

**Requirements:** FR-CHT-01, FR-CHT-02, FR-CHT-03, FR-CHT-05, FR-CHT-06, FR-CHT-10

- Given a new message, then its chat moves up and shows the latest preview and correct unread count.
- Given part of a name, when I search, then matching people and chats appear.
- Given words from an old message, when I search on Android, then the message appears and opens in place.
- Given nothing matches, then I see a "no results" message.

### US-12 Organise my chats

As a user, I want to keep my chat list tidy.

**Requirements:** FR-CHT-04, FR-CHT-07, FR-CHT-08, FR-CHT-09, FR-CHT-11

- Given I open a chat's menu, then I see only the actions that apply to that chat.
- Given I pin a chat, then it appears once, at the top, on all my devices.
- Given I mute a chat, then it stops alerting me but still shows unread messages.
- Given I delete a chat, then it is removed from my devices only.

## People and groups

### US-13 Find people

As a user, I want to find people I know, without being forced to share my contacts.

**Requirements:** FR-PPL-01, FR-PPL-02, FR-PPL-03, FR-PPL-04, FR-PPL-05, FR-PPL-06, FR-PPL-07

- Given I allow contact matching, then people already on Whisprr Online appear in People.
- Given I refuse, then I can still find people by exact username and add them.
- Given a partial username, when I search, then no list of strangers is shown.
- Given I turn matching off, then my uploaded contact data is deleted.

### US-14 Create and run a group

As a group admin, I want to create a group and control its membership.

**Requirements:** FR-GRP-01, FR-GRP-02, FR-GRP-04, FR-GRP-05, FR-GRP-06, FR-GRP-08, FR-GRP-09, FR-GRP-10

- Given a name and at least one person, when I create the group, then I become its admin.
- Given someone's settings prevent it, then they are not added and I am told only that they cannot be added.
- Given I add someone, then they see messages only from that point on.
- Given I remove someone, then they cannot read later messages.
- Given I am not an admin, then I do not see admin actions.

### US-15 Take part in a group

As a group member, I want to chat, see who is there and leave when I choose.

**Requirements:** FR-MSG-02, FR-GRP-03, FR-GRP-07, FR-ATT-08, FR-ATT-09

- Given I open Group info, then the member count matches the member list and chat header.
- Given I leave, then I stop receiving messages and the group sees a notice.
- Given I am the last admin and I leave, then the longest-standing member becomes admin.

## Privacy and safety

### US-16 Control my privacy

As a user, I want to decide what others see and who can reach me.

**Requirements:** FR-PRV-01, FR-PRV-02, FR-PRV-03, FR-PRV-04, FR-MSG-14

- Given my number is visible to Nobody, then no one sees it on my profile.
- Given I turn off read receipts, then others cannot see mine and I cannot see theirs.
- Given group invitations are set to My contacts, then other people cannot add me.

### US-17 Handle unwanted contact

As a user, I want to stop and report abuse.

**Requirements:** FR-PRV-05, FR-PRV-06, FR-PRV-07, FR-PRV-11

- Given a stranger's first message, then I can accept, block or report before they see that I have read it.
- Given I block someone, then they cannot message me and are not told.
- Given I report a message, then I see exactly what will be shared, and can cancel.

### US-18 Review a report

As a safety reviewer, I want to act on reports fairly without seeing private chats.

**Requirements:** FR-PRV-08, FR-PRV-09, FR-PRV-10

- Given a report, then I see only what the reporter shared.
- Given I suspend an account, then my name, reason and time are recorded.
- Given an account is suspended, then its owner sees the reason and how to appeal.

### US-19 Check a chat is secure

As a privacy-conscious user, I want to confirm that no one is intercepting my chat.

**Requirements:** FR-MSG-15, FR-MSG-16

- Given we compare codes in person, when they match, then I can mark the person as verified.
- Given a contact's code changes, then I see a notice and any verified mark is removed.

### US-20 Protect my messages with a recovery key

As a user, I want a recovery key, so that losing my phone does not mean losing my messages.

**Requirements:** FR-BAK-01, FR-BAK-02, FR-BAK-03, FR-BAK-07, FR-BAK-08

- Given I turn on recovery, then I must save the key and show that I have it before finishing.
- Given recovery stops working, then I am told and shown what to do.
- Given I replace the key, then the old one no longer works.
- Given I turn recovery off, then the recovery key no longer works, and my linked browsers still show my messages.

## Settings

### US-21 Control notifications

As a user, I want useful alerts that do not reveal private messages.

**Requirements:** FR-NOT-01, FR-NOT-02, FR-NOT-03, FR-NOT-04, FR-NOT-05, FR-NOT-06, FR-NOT-07

- Given default settings, when a message arrives, then the alert does not show its text.
- Given I read a message on one device, then its alert clears on the others.
- Given I tap an alert, then the right chat opens.

### US-22 Make the app comfortable

As a user, I want a theme, layout and text that suit me.

**Requirements:** FR-SET-01, FR-SET-02, FR-SET-03, FR-SET-05, FR-SET-06, FR-SET-07

- Given I choose System, when my device switches theme, then the app follows.
- Given Bangla text in a name or message, then it displays and can be searched correctly.
- Given a laptop-width browser, then I see the chat list and open chat side by side.
