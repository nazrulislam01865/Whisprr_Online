# Key flows

## Sign up or sign in on Android

```mermaid
sequenceDiagram
  participant U as User
  participant A as Android app
  participant W as Whisprr service
  participant S as SMS provider
  participant M as Authentication service
  U->>A: Enter phone number
  A->>W: Request code
  W->>W: Check limits
  W->>S: Send code
  S-->>U: SMS
  U->>A: Enter code, and PIN if set
  A->>W: Verify
  W-->>A: One-time ticket, tied to this app's request
  A->>M: Start login with the ticket
  M->>W: Check ticket
  W->>M: End the previous phone's session
  W-->>M: Permanent account ID
  M-->>A: Session tokens
  A->>W: Login complete
  W->>M: Close the browser session, keep one phone
  A->>U: Set up profile, or recovery and linked browsers
```

- The native screens in the designs are kept. The login step needs a brief browser hop. [Prototype PT-04](../06-prototypes/pt-04-phone-login.md) showed that it passes without user input on the server side. The Android side is still to be tested.
- **Custom login pages:** two pages in the authentication service are replaced for this flow, and a third for [linking a browser](#link-a-browser). They continue automatically only if the person has just signed in as part of the same request. Otherwise they clear the old session and need a new ticket. This stops an interrupted login from opening someone else's account.
- **Tickets** work once, for one minute, and only with a secret (PKCE) held by the app that asked.
- **"Login complete"** closes the browser session and settles the case of two phones signing in together.
- If a login fails after the old phone is signed out, the user requests another code.
- Ending sessions uses the authentication service's admin API, which PT-04 confirmed.
- A new account gets a neutral placeholder name in Matrix, then sets its real name, photo and username in the Whisprr service.
- A returning account is offered recovery. Linked browsers stay signed in, and the new phone lists them with one button to remove them all (D-22). This matters most when a phone number has passed to a new owner.

## Send and receive a message

```mermaid
sequenceDiagram
  participant A as Sender's app
  participant S as Synapse
  participant P as Policy module
  participant B as Recipient's app
  A->>A: Save, show "sending", encrypt
  A->>S: Encrypted message with a unique ID
  S->>P: Check
  P-->>S: Allowed
  S-->>A: Accepted, show one tick
  S-->>B: Deliver, or send a push signal first
  B->>B: Decrypt and save
  B->>S: Encrypted delivery signal to sender
  S-->>A: Show two ticks
  B->>S: Read receipt, if allowed
  S-->>A: Show as read
```

- **No duplicates:** each message has a unique ID, so a retry is recognised as the same message.
- **Delivered signal:** Matrix has no standard one, so the recipient's app sends a small encrypted device-to-device message. Signals are grouped and sent every few seconds to limit traffic. In a group, the sender's app counts them. **Prototype PT-07.**
- **Read receipts off:** the app sends the private form of receipt, which keeps the user's own devices in step without telling others.
- **Clocks:** order follows the server, not device clocks.

## Send an attachment

1. The app removes location data, creates a preview and encrypts both with a new key.
2. It uploads the encrypted file.
3. It sends an encrypted message containing the file's address and key.
4. The recipient downloads and decrypts the file.

The server stores the file but never sees its name, type or key. Synapse enforces the 25 MB limit.

## Link a browser

1. The web app shows a QR code that expires quickly and works once.
2. The phone scans it, and the two devices open an encrypted channel.
3. The phone shows two digits, which the user types into the browser. This proves that both ends share the same secret.
4. The phone asks the user to confirm, and asks for the screen lock.
5. The Whisprr service checks the four-browser limit and gives the phone a one-time ticket for this browser's code.
6. The phone opens the approval page with the ticket. The page approves the browser without another SMS code or tap, and the phone's browser session is then closed.
7. The phone passes the encryption identity and backup key through the encrypted channel.
8. The browser loads encrypted history from the server, newest first, and decrypts it.
9. The phone shows "New browser linked" and the browser joins the device list.

- **Ticket:** it works once, for one minute, for one account and one browser code. Only the phone can request it; a linked browser cannot.
- **Custom approval page:** a third page in the authentication service is replaced. It continues automatically only for the code that the phone has just confirmed. For any other code, the standard warning page stays.
- **Limits:** the Devices module refuses a fifth browser and unlinks browsers unused for 30 days.

[PT-02](../06-prototypes/pt-02-qr-linking.md) tested this flow, except for the screen lock and the 30-day rule.

## Turn on recovery, and recover

**Turning on:** the app generates a recovery key, shows it, offers to save it to a password manager or a file, and asks the user to confirm part of it. The recovery key can then open the encrypted key backup.

**Key backup:** every account has one from the start, even without recovery (D-25). Its key is held by the user's own devices and passed to a browser when it is linked. The server cannot open it.

**Turning off:** the data that lets the recovery key open the backup is deleted, and the backup key is changed so that an old recovery key is useless. The backup itself stays for linked browsers.

**Recovering:** after signing in on a new phone, the user enters the recovery key. The app unlocks the backup and loads history as a browser does.

| Situation | Result |
|---|---|
| Has the recovery key | Full history returns |
| Lost the key, but has a linked browser | The browser can approve the phone and pass on the keys, then a new recovery key is made. **Prototype PT-03** |
| Lost the key and all devices | Account, contacts and groups return. Old messages cannot be opened |

**Starting fresh** (the last case): a new key backup and encryption identity are created, and contacts see a security notice. The old backup stays on the server, still locked, for 30 days (D-28). During that time the recovery key can restore it, and then the server deletes it. This protects against a mistaken tap, and against someone who takes over the phone number destroying the owner's history. The library deletes the old backup at once, so this needs our own steps, **to be tested in PT-03**.

## Contact someone new

1. A finds B by exact username or contact matching, and writes a message.
2. The policy module checks blocks and limits, then allows an invitation.
3. If A is not in B's contacts, B sees a **message request** showing A's name and username only.
4. B accepts, blocks or reports. After accepting, B can read A's messages.

## Add someone to a group

1. An admin selects a person.
2. The policy module checks that the group is not full and that the person's group setting allows it. If not, the admin sees "cannot be added".
3. The person's app joins automatically, because their own setting has already allowed it.
4. The person can read messages from that point on. When someone leaves, the encryption key changes before the next message.

Before the last admin leaves, the app makes the longest-standing member admin. If an account is deleted, the Whisprr service does this instead.

- Every group is created with history set to `joined`, and this cannot be changed later (ADR-16).
- When many people are added at once, the app adds them in batches and shows progress.

## Block someone

1. The block is saved in the Whisprr service, which hides the blocker's photo and last seen and prevents new invitations.
2. It is also added to the Matrix ignore list, so the server stops passing on that person's messages.
3. The blocked person's messages stay on one tick. They are not told.

## Report a message

1. The user selects messages. The app shows exactly what will be sent.
2. The app sends the readable text and any chosen attachments to the Safety module over an encrypted connection.
3. The service checks that the message exists and who sent it. It **cannot prove the text is genuine**, because it cannot read the original. Reviewers are told this.
4. A reviewer acts, and the action is recorded. Suspension ends all sessions.

## Delete

| Action | What happens |
|---|---|
| Delete a message for me | Hidden on all of the user's devices |
| Delete a message for everyone | Replaced by a note at once. The server removes its encrypted copy within a day, and the attachment is deleted |
| Delete a chat | Hidden and cleared on the user's own devices |
| Leave a group | The user stops receiving messages; a notice appears |
| Delete account | See below |

**Deleting an account:** all sessions end at once. The username, profile, photo, contacts and key backup are removed within 30 days, along with the phone number. Messages already sent stay in other people's chats, shown as from a deleted account (CR-09).

Someone without the app can do this on a web page after verifying their number by SMS.
