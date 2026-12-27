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

**Replacing the key:** the app changes the backup key and copies every message key into a new backup. It then stores the new secrets, deletes everything the old recovery key could open, and tells the Whisprr service to clear any copy it set aside. The library's own function must not be used alone, because it leaves the old key working (CR-24).

**Turning off:** the same steps, but no new recovery key is made. The new backup stays for linked browsers, which receive its key by themselves.

**Recovering:** the app asks for the recovery key straight after the SMS code, because messages that arrive in between may stay locked. It then unlocks the backup and loads history as a browser does.

| Situation | Result |
|---|---|
| Has the recovery key | Full history returns. Messages sent while no phone worked normally return too, as explained below |
| Lost the key, but has a linked browser | Both screens show the same three numbers. After the user confirms them, the browser passes on the keys and a new recovery key is made |
| Lost the key and all devices | Account, contacts and groups return. Old messages cannot be opened |

**Messages sent while no phone works** may stay locked for good, even with the recovery key, because no device was there to receive their keys. A linked browser prevents this, and so does the stand-by device below. The app still explains the risk during recovery, and suggests linking a browser when recovery is turned on (CR-26).

**Stand-by device** (CR-27): a locked, sleeping device on the server that collects message keys while no phone works. Only people who turn recovery on have one.

1. **Turning recovery on** creates it. The recovery key can open it.
2. **The phone then renames itself**, which makes contacts' apps look at the account's devices again. Without this step, some contacts never use the stand-by device, because of a fault in Synapse.
3. **Recovering** reads the collected keys first, then loads the key backup, waits until all keys are saved in the backup, and only then makes a new stand-by device. The order matters: the library saves collected keys without comparing them, so if the backup is loaded first, a collected key can replace a better copy and older messages stay locked. The library's ready-made function must not be used, because it can replace the device after a failed read and destroy the keys.
4. **Replacing the recovery key** makes a new one. **Turning recovery off** or **starting fresh** deletes it, so keys it had collected are not in the 30-day copy.

The feature is experimental, so a switch can turn it off. Messages from the gap then stay locked, as they would without it, and nothing else changes.

**Starting fresh** (the last case) keeps the old backup, still locked, for 30 days (D-28):

1. Before any new phone is signed in, the Whisprr service sets aside a copy of the locked backup and the locked secrets. The phone cannot delete this copy.
2. The user chooses to start without old messages. The service permits this once, only on that phone, and within 10 minutes of the SMS sign-in.
3. The app creates a new encryption identity and backup. Linked browsers are signed out, and contacts see a security notice.
4. For 30 days, the recovery key can restore the old messages. The service then deletes the copy.

This protects against a mistaken tap, and against someone who takes over the phone number destroying the owner's history. All these steps were tested in [PT-03](../06-prototypes/pt-03-recovery.md).

## Contact someone new

1. A finds B by exact username or contact matching, and writes a message.
2. The policy module checks blocks and limits, then allows an invitation.
3. If A is not in B's contacts, B sees a **message request** showing A's name and username only.
4. B accepts, declines, blocks or reports. After accepting, B can read the messages that A sent since the invitation, because one-to-one chats have their history set to `invited` (ADR-16).

The app opens the chat as soon as B accepts, so A then sees those messages as read.

An app must wait until the server confirms the invitation before it encrypts the first message. Otherwise the message is not encrypted for B. The Android library does this by itself; the web library does not.

A is not told about a decline. A's chat keeps saying that B hasn't accepted yet. The server limits how often one person can be invited: 5 times quickly, then about once every 6 minutes.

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
