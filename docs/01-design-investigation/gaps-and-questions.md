# Gaps and questions

**Priority**

- **High:** affects scope or architecture, or blocks a main journey.
- **Medium:** needed before the related feature is built.
- **Low:** polish or clean-up.

Priorities are proposals for the owner to confirm.

## Missing designs

| ID | Priority | What is missing |
|---|---|---|
| G-01 | High | People tab |
| G-02 | High | Profile: view and edit name, photo, bio and username; viewing another person's profile |
| G-03 | High | Incoming, ringing, declined, unanswered, reconnecting and failed calls |
| G-04 | High | Group call layout and joining |
| G-05 | High | Recording, reviewing, sending and playing voice messages |
| G-06 | Medium | Contents of the "more" menu in chats |
| G-07 | High | Message actions: react, reply, copy, forward, edit, delete |
| G-08 | High | Block, report, and handling messages from strangers |
| G-09 | High | Log out, delete account, change number |
| G-10 | High | Tablet and desktop layouts |
| G-11 | High | Web sign-in and managing signed-in devices |
| G-12 | Medium | Light theme, and the Mist and Blush accents in use |
| G-13 | High | Empty, loading, error and offline states, including "no results" |
| G-14 | High | Country picker, invalid number, wrong or expired code, resend, too many attempts |
| G-15 | Medium | Permission requests for contacts, notifications, microphone, camera and photos |
| G-16 | High | Message states: sending, sent, delivered, read, failed |
| G-17 | Medium | Media viewer, preview and caption, upload progress, video, Files and Links tabs |
| G-18 | Medium | Group management: photo, rename, remove, leave, change admin, delete |
| G-19 | High | How contacts are found, and inviting people who have not joined |
| G-20 | Medium | Choosing and changing a username, and its rules |
| G-21 | Medium | Terms, privacy policy, help and about |
| G-22 | Medium | Notification appearance, call alerts, and muting a single chat |
| G-23 | Low | How to pin, archive and delete a chat |
| G-24 | High | Phone number visibility setting |
| G-25 | Low | Typing indicator, and who has read a group message |
| G-26 | Low | All options in the Privacy menus |
| G-27 | Medium | New call picker opened from the Calls tab |

## Contradictions and errors

| ID | Priority | Screens | Issue | Suggested fix |
|---|---|---|---|---|
| I-01 | Low | 08, 12 | The "Weekend plans" header names three people; Group info lists four, adding Ria | Use one member list |
| I-02 | Low | 05, 07, 08 | Chats previews show older messages, not the latest in each thread | Preview the latest message |
| I-03 | Medium | 05, 07, 08 | Both chats show unread counts although the user has replied. Only one of Maya's messages follows the user's reply, yet the count is 2; none follow it in "Weekend plans", yet the count is 3 | Define when messages become read |
| I-04 | High | 02 | The sample `1X XXX XXXX` has 9 digits; Bangladeshi mobile numbers have 10 after +880 | Use `1XXX XXXXXX` |
| I-05 | Medium | 02–04 | The top-left arrow points right | Point it left |
| I-06 | High | 04, 10, 11, 17 | Usernames are displayed and searched but never set up | Add username setup or remove usernames |
| I-07 | High | 02, 18 | Number visibility control is promised but missing | Add the setting or change the text |
| I-08 | Medium | 07, 14, 15 | Direct chat has a video call button but no voice call button | Add voice call |
| I-09 | Medium | 15, 16 | The speaker icon is labelled "Speaker" in one call screen and "Voice" in the other | Separate speaker from switching to voice |
| I-10 | Low | 17 | "Your Luma profile" is hidden behind decoration | Shorten the text or move the decoration |
| I-11 | Low | 05, 14, 17 | Settings has a back arrow although it is a main tab; Chats and Calls do not | Remove it |
| I-12 | Low | 07 | The date marker says 4:18 PM but the first message is at 4:39 PM | Match the first message, or show only the date |
| I-13 | Low | 05, 13, 14, 20 | Selected chips use three different outlines | Use one selected style |
| I-14 | Low | 05, 07, 14 | Chats shows times without AM or PM; other screens include them | Use one format that follows device settings |
| I-15 | Low | 12, 16, 17 | The user is "Samira Khan" but the avatar shows "YO" | Use real initials |
| I-16 | Low | 05 | The pinned chat also appears under Recent chats | Show it once |
| I-17 | Low | Several | Section labels vary in colour and capitalisation | Define one style per level |
| I-18 | Low | Several | Side margins vary between 20, 22 and 24px | Use one margin |
| I-19 | Medium | 05, 06 | Search offers "messages", but a note says it matches only people and preview text | Decide the scope of search |
| I-20 | Low | 07 | The sender's name appears above messages in a one-to-one chat | Show names only in groups |
| I-21 | Low | 10, 17 | Lists use two different arrow styles | Use one |
| I-22 | Low | Several | Four nearly identical greys are used for secondary text | Use one value |

## Text to replace

| Screen | Text |
|---|---|
| 01 | "Explore the demo"; "Design preview · Nothing is sent or saved" |
| 02 | "This preview won't send an SMS. Use a sample number."; "Demo only · Don't enter your real number" |
| 03 | "In the real app, you'd receive a six-digit code…"; "Preview code: 246810" |
| 06 | "Search matches people and preview text in this concept." |
| 15 | "Design preview · no microphone access" |
| 16 | "Illustrated preview · no camera access" |
| 17 | "Luma preview · Your demo preferences stay on these screens." |
| 18 | "Changes here are for the design preview only." |

The placeholder name "Luma" appears on screens 01, 04, 05, 15, 16, 17 and 19 and becomes "Whisprr Online" (D-01). The longer name needs checking in tight spaces.

## Adapting to Android and web

| ID | Platform | Work needed |
|---|---|---|
| A-01 | Android | Replace the iPhone-style status bar and home indicator with Android system bars |
| A-02 | Android | Support the system Back action on every screen, including during calls and with sheets open |
| A-03 | Android | Design permission requests, message notifications and full-screen incoming calls |
| A-04 | Android | Support a range of screen sizes and larger system text |
| A-05 | Web | Design wide layouts; a chat list beside the open conversation is the natural starting point |
| A-06 | Web | Define keyboard use, visible focus, hover and right-click behaviour |
| A-07 | Web | Replace phone patterns: bottom navigation, bottom sheets and the camera shortcut |
| A-08 | Web | Design sign-in, browser permissions and browser notifications |
| A-09 | Both | Define what stays in step between devices: messages, read status, settings and calls |

Settings that may work differently on the web include speaker selection and the app icon badge. Phase 3 should confirm what browsers support.

## Open questions

These are the questions as raised in Phase 1. Later answers are tracked in the [Phase 2 question log](../02-requirements/risks-and-questions.md#phase-1-questions).

| ID | Priority | Question | Why it matters |
|---|---|---|---|
| Q-01 | High | Are voice, video and group calls part of the first release? | Calls add major cost and infrastructure |
| Q-02 | High | Must messages and calls be end-to-end encrypted? | Affects search, web access, backups and most of the architecture |
| Q-03 | High | On the web, do people sign in by SMS code, by linking their phone, or both? | Needs new screens and security rules |
| Q-04 | High | Can one account be used on several devices, with full history on each? | Decides how messages are stored and synced |
| Q-05 | High | Is the first release for Bangladesh only, or other countries too? | Affects SMS cost, number formats and legal duties |
| Q-06 | High | Do users have usernames, and are they required? | Sign-up never asks for one |
| Q-07 | High | May the app read phone contacts to find friends? | Affects privacy, permissions and the People tab |
| Q-08 | High | How many users are expected at launch and after a year, and what are the budget and target date? | Guides technology and roadmap |
| Q-09 | Medium | Is 256 the real group limit, and how many people can join a group call? | Affects capacity planning |
| Q-10 | Medium | Are the light theme and extra accents needed at launch? | They need further design |
| Q-11 | Medium | Is English enough, or is Bangla also needed? | Affects layout, fonts and text handling |
| Q-12 | Medium | What file types and sizes are allowed, and is video included? | Affects storage cost |
| Q-13 | Medium | How long are messages kept, and what happens when an account is deleted? | Privacy and legal requirement |
| Q-14 | Medium | Who will design the missing screens, and are editable source files available? | Affects the roadmap |
| Q-15 | Low | Will Whisprr Online have a new logo, or keep the chat-bubble icon? | Branding |
| Q-16 | Low | Should "Explore the demo" be removed from the real product? | It appears to exist only for the design preview |
