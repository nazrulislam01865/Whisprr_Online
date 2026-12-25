# Screen inventory

All 20 supplied screens, in file order. Text in quotation marks is copied from the designs. IDs beginning `G-` and `I-` refer to [Gaps and questions](gaps-and-questions.md).

| Area | Screens |
|---|---|
| Getting started | 01–04 |
| Chats and messaging | 05–09 |
| Starting chats and groups | 10–13 |
| Calls | 14–16 |
| Settings | 17–20 |

## Getting started

### 01 Welcome (`01-welcome.png`)

- **Purpose:** introduce the product and start sign-up.
- **Content:** logo, illustrated chat bubbles, heading "Your people. Your pace."
- **Actions:** "Get started", "Explore the demo".
- **Notes:** the footer is demo text. There is no separate log-in route or link to legal terms (G-21).

### 02 Phone sign-in (`02-signin.png`)

- **Purpose:** collect a mobile number. Step 1 of 3.
- **Content:** number field with a fixed "BD +880" prefix; text saying the number helps friends find you and that Settings controls who sees it.
- **Actions:** top-left arrow, "Continue".
- **Notes:** the arrow points right (I-05), the sample number is one digit short (I-04), and the promised number setting is missing (I-07). No country picker or error state is shown (G-14).

### 03 Code verification (`03-otp.png`)

- **Purpose:** confirm the number with a six-digit SMS code. Step 2 of 3.
- **Content:** a single code field and a visible preview code.
- **Actions:** top-left arrow, "Verify and continue", "Change phone number".
- **Notes:** no resend, countdown, expiry or wrong-code state (G-14).

### 04 Profile setup (`04-setup.png`)

- **Purpose:** set a display name and optional photo. Step 3 of 3.
- **Content:** avatar with placeholder initials "YO", camera button, display name field.
- **Actions:** top-left arrow, camera button, "Open Luma".
- **Notes:** a username is never requested, although later screens show one (I-06).

## Chats and messaging

### 05 Chats (`05-inbox.png`)

- **Purpose:** home screen listing conversations.
- **Content:** search field; filters "All", "Unread" and "Groups"; one pinned chat; six recent chats with avatar, name, preview, time and unread count; bottom navigation.
- **Actions:** compose, search, filter, open a chat, switch tab.
- **States shown:** pinned, unread, read. Previews cover text, a shared file and a voice message.
- **Notes:** the pinned chat also appears in the recent list (I-16). Previews do not match the open threads (I-02).

### 06 Search (`06-search.png`)

- **Purpose:** find conversations and people.
- **Content:** search field, "Recent matches" with three results, a concept note.
- **Actions:** back, type a search, open a result.
- **Notes:** full message search is promised but not shown (I-19). There is no "no results" state (G-13).

### 07 Direct chat (`07-direct.png`)

- **Purpose:** one-to-one conversation.
- **Content:** header with avatar, name and "Active now"; date marker; message bubbles; times; double ticks on sent messages; composer.
- **Actions:** back, video call, more menu, add attachment, type, record voice, send.
- **Notes:** no voice call button (I-08). The more menu is not designed (G-06).

### 08 Group chat (`08-thread.png`)

- **Purpose:** group conversation.
- **Content:** as 07, with a member list in the header, sender names, an image message and a heart reaction with a count.
- **Actions:** as 07.
- **Notes:** the header names three people while Group info lists four (I-01). How a reaction is added is not shown (G-07).

### 09 Attachment sheet (`09-attachment.png`)

- **Purpose:** choose something to send, shown over screen 08.
- **Actions:** "Photos", "Camera", "Files", close.
- **Notes:** no preview, caption, upload progress or video option (G-17).

## Starting chats and groups

### 10 New chat (`10-newchat.png`)

- **Purpose:** start a conversation.
- **Content:** search by name or username, "New group" entry for "up to 256 people", four known people with usernames, a contact privacy statement.
- **Actions:** back, search, new group, choose a person.
- **Notes:** how "People you know" is filled is not explained (G-19).

### 11 New group (`11-newgroup.png`)

- **Purpose:** name a group and choose members.
- **Content:** group name, people search, two selected chips, four people with checkboxes, a visibility statement.
- **Actions:** back, edit name, search, select, "Create group".
- **Notes:** no group photo option or minimum-member rule is shown (G-18).

### 12 Group info (`12-groupinfo.png`)

- **Purpose:** show group details.
- **Content:** name, "4 members · Created Oct 12", three media thumbnails, a member list with "Group admin" and "Member" roles.
- **Actions:** back, "See conversation", "Add people", "See all".
- **Notes:** no leave, rename, remove, role change or mute action (G-18).

### 13 Shared media (`13-media.png`)

- **Purpose:** browse items shared in a group.
- **Content:** tabs "Photos", "Files" and "Links"; nine photos grouped by month.
- **Actions:** back, change tab, open a photo.
- **Notes:** only the Photos tab is shown, and there is no full-screen viewer (G-17).

## Calls

### 14 Calls (`14-calls.png`)

- **Purpose:** call history and starting calls.
- **Content:** filters "All calls" and "Missed"; five calls grouped by "Today" and "Yesterday" with type, direction and time; a prompt card; bottom navigation.
- **Actions:** new call, filter, call back by voice or video, switch tab.
- **Notes:** the new-call picker is not designed (G-27). Group video appears in history but has no call screen (G-04).

### 15 Voice call (`15-voice.png`)

- **Purpose:** active one-to-one voice call.
- **Content:** "Connected" status, avatar, name, timer, sound wave.
- **Actions:** back, "Mute", "Speaker", "Video", "End".
- **Notes:** only the connected state is shown (G-03). What Back does during a call is unclear.

### 16 Video call (`16-video.png`)

- **Purpose:** active one-to-one video call.
- **Content:** remote video, timer, name label, small self-view.
- **Actions:** back, "Mute", "Camera", "Voice", "End".
- **Notes:** "Voice" uses the speaker icon, so its meaning is unclear (I-09). There is no camera-flip control.

## Settings

### 17 Settings (`17-settings.png`)

- **Purpose:** settings home.
- **Content:** profile card; links to Profile, Privacy, Notifications and Appearance; bottom navigation.
- **Actions:** back, open a section, switch tab.
- **Notes:** the profile card text is partly hidden (I-10), and the back arrow is out of place on a main tab (I-11). Profile is not designed (G-02). There is no log out, delete account, help or legal entry (G-09, G-21).

### 18 Privacy (`18-privacy.png`)

- **Purpose:** control visibility and contact.
- **Content:** Last seen, Profile photo and Group invitations, each set to "My contacts"; Read receipts and Silence unknown callers, both on.
- **Notes:** the other choices in each menu are not shown (G-26). There is no phone number setting (I-07) or block list (G-08).

### 19 Notifications (`19-notifications.png`)

- **Purpose:** control alerts.
- **Content:** on: Direct messages, Group messages, In-app sounds, App icon badge. Off: Reactions, Message previews.
- **Notes:** no call or per-chat notification setting (G-22).

### 20 Appearance (`20-appearance.png`)

- **Purpose:** choose theme and chat accent.
- **Content:** "System", "Light" and "Dark" (selected); accents "Lime" (selected), "Mist" and "Blush"; a chat preview.
- **Notes:** the light theme and the other two accents are not shown in use (G-12).
