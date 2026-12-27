# Security and privacy

## What is being protected

1. The content of messages and attachments.
2. Accounts, against takeover.
3. Information about who talks to whom.
4. Phone numbers and contact lists.
5. The service itself, against abuse and outage.

## Threats and responses

| Threat | Main protections | What remains |
|---|---|---|
| Someone listens on the network | TLS, plus end-to-end encryption | They can see that the service is being used |
| Server or database is stolen | Message content is encrypted with keys the server lacks; sensitive fields are encrypted | Membership, timing, names and settings are exposed |
| A dishonest or compromised server adds a hidden device | Each user's devices are signed by their own identity; apps send only to signed devices and hide messages from unsigned ones; security code comparison | Users who ignore a security notice are at risk |
| Compromised web server sends harmful code | Strict content security policy, controlled releases, file integrity checks, alerts on unexpected changes | Cannot be fully prevented for a web app (R-06) |
| Phone number is taken over | Optional PIN, notice to the old phone, security notices to contacts | Without a PIN, the attacker gains the account but not old messages. They cannot destroy the locked old message keys for 30 days (tested in PT-03) |
| Leftover browser login opens the wrong account, or is used by another app | Custom login pages accept only a login made in the same request, or a browser code the phone has just confirmed; browser session closed afterwards | Depends on the custom pages, so they are tested with every update |
| Login ticket is stolen | Works once, for one minute, and only with the requesting app's secret | Malware controlling the phone |
| Phone is stolen while unlocked | Screen lock before linking a browser or showing security settings; remote sign-out by registering on a new phone | Visible messages can be read |
| Malicious QR code | Clear confirmation screen, two digits typed from phone to browser, approval ticket limited to one code, short expiry, notice of every new link | A user can still be tricked into approving |
| Someone opens many QR codes to stop others linking browsers | Limit for each network address | An attacker with many addresses can still delay linking. Linked browsers are not affected |
| Unknown app imitates Whisprr Online | Only Whisprr Online's own apps may register with the authentication service | Fake apps can still ask people for their codes |
| Server copy of message keys is stolen | Encrypted with a key held only by the user's devices and, if recovery is on, opened by the recovery key | Its size and the number of keys are visible |
| Recovery key is stolen | Key alone is not enough; the account is needed too | Both together open the full history. Replacing the key stops this, but the old key still opens a copy of the server's data stolen earlier, including the identity keys |
| Someone who has only the SMS code replaces or deletes the stand-by device | It must be signed by its owner, so an unsigned replacement gets no keys and nothing can be read | Messages sent while no phone worked may stay locked |
| Whisprr service is misused to reach encrypted account data | To set the old backup aside, it opens a session of its own for a moment, only during an SMS sign-in. Each use is recorded and ended at once | It cannot read messages, but a compromised service could act on accounts. The security review must cover this |
| Bulk checking of phone numbers or usernames | Limits by account and network, exact matching only, no lists of similar names | Slow, small-scale checking (R-13) |
| SMS fraud | Limits by number, network and country; daily spending cap | Some cost before limits apply |
| Harmful files or links | No automatic opening; warning for programs; link previews off at launch | The server cannot scan encrypted files |
| Misuse by staff | Separate accounts with multi-factor login, limited roles, permanent action records, regular review | Reviewers see reported content |

## Keys

| Key | Held by | Purpose |
|---|---|---|
| Device keys | Each device | Identify the device and receive messages |
| Identity keys | User's devices; an encrypted copy on the server | Sign the user's own devices |
| Chat keys | Devices in the chat; encrypted copies in the backup | Encrypt messages |
| Backup key | User's devices only | Open the encrypted copies of chat keys |
| Recovery key | The user only | Open the backup and identity copy |
| Phone field and lookup keys | Server secret store, separate from the database | Protect stored phone numbers |
| Service secrets | Server secret store | Connect services; changed regularly |

**Chat keys** change when a member or device leaves, and after 100 messages or 7 days (proposed), whichever comes first. New members receive only the current and later keys. This depends on every group having its history set to `joined`; with Matrix's usual setting, apps also pass on earlier keys. One-to-one chats use `invited`, so that a new person can read the first message after accepting (CR-28), and nobody else can be added to them. The policy module locks this setting, even for group admins.

**Unsigned devices:** apps do not send messages to a device that its owner has not signed. They also hide messages that come from one. This closes the easiest way for a server to add a secret listener. Both apps must turn this on, because it is not the libraries' default.

## Web protections

- A content security policy allows scripts only from Whisprr Online's own domain, with no inline scripts. One exception, `wasm-unsafe-eval`, lets the page run the encryption module.
- Third-party scripts, including analytics, are not loaded in the chat app.
- The web app, staff console and user attachments use separate domains.
- Attachments are decrypted locally and never run as web pages.
- Logging out clears local messages and keys.

## Limiting what the server learns

| Measure | Effect |
|---|---|
| Random account IDs | Message records contain no phone number or username |
| Separate databases and logins | Linking a chat member to a phone number needs access to two systems |
| Matrix presence turned off | Activity is stored only as one latest value |
| Push signals without names or text | Google and browser makers learn only that something arrived |
| Network addresses kept in logs for at most 7 days (proposed) | Limits tracking |
| Matrix profiles left empty and its user search turned off | Privacy settings cannot be bypassed |

The privacy policy must state plainly that the service can see membership, group names, sender, time and reactions being made.

## Requests from authorities

Whisprr Online cannot provide message text it cannot read. For other data, staff follow a written process approved by a lawyer: check that the request is lawful, provide only what is required, record it, and tell the user where the law allows. No hidden access may be built into the apps.

## Before launch

1. An independent review of the apps, the custom message formats, recovery and linking, including the service's access to accounts (CR-25).
2. A penetration test of the servers, web app and staff console.
3. A tested process for security incidents, including telling users and authorities.
4. A public address for reporting security problems.
5. A process to install important Matrix security updates within 7 days, or 48 hours if critical.
