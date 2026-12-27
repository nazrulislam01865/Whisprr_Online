# Data and interfaces

## Where data lives

| Data | Location | Readable by the server | Kept until |
|---|---|---|---|
| Message text and reaction emoji | Synapse, encrypted | No | Deleted from the chat |
| Attachments | Object storage, encrypted | No | Their message is deleted |
| Encrypted key backup | Synapse, encrypted | No | It is replaced or the account is deleted |
| Locked copy of the old backup and its secrets, set aside when a new phone signs in | Whisprr service, encrypted by the user's devices | No | 30 days, or the recovery key is replaced or turned off, or the account is deleted |
| Stand-by device and the message keys it collects (CR-27) | Synapse, encrypted by the user's and contacts' devices | No | It is replaced, recovery is turned off, the user starts fresh, or the account is deleted |
| Chat members, group names and photos, sender, time | Synapse | Yes | The chat no longer exists |
| Read receipts | Synapse | Yes | The chat no longer exists |
| Phone number | Whisprr service, encrypted field | Yes, by the service | Account deletion |
| Name, username, bio, photo | Whisprr service | Yes | Account deletion |
| Contacts, blocks, privacy settings | Whisprr service | Yes | Removed by the user or account deletion |
| Last active time | Whisprr service, latest value only | Yes | Replaced by the next value |
| Reported content | Whisprr service, encrypted field | Yes, by reviewers | 180 days after the case closes |
| Staff and security records | Whisprr service | Yes | 12 months |
| Readable messages, search index, keys | User's devices | Not on the server | Removed by the user or on log-out |

Names and photos are kept in the Whisprr service, not in Matrix profiles, because Matrix shows a profile to everyone the user shares a chat with. This lets the privacy settings work.

## Whisprr service data model

```mermaid
erDiagram
  ACCOUNT ||--|| PROFILE : has
  ACCOUNT ||--|| PRIVACY_SETTINGS : has
  ACCOUNT ||--o{ USERNAME_HISTORY : held
  ACCOUNT ||--o{ LINKED_DEVICE : uses
  ACCOUNT ||--o{ KEPT_BACKUP : "set aside for"
  ACCOUNT ||--o{ CONTACT : lists
  ACCOUNT ||--o{ BLOCK : sets
  ACCOUNT ||--o{ REPORT : files
  REPORT ||--o{ REPORT_ITEM : contains
  REPORT ||--o{ STAFF_ACTION : leads_to
  STAFF_USER ||--o{ STAFF_ACTION : takes
  ACCOUNT {
    uuid id
    string matrix_id
    bytes phone_encrypted
    bytes phone_lookup
    bytes pin_hash
    string status
  }
  PROFILE {
    string username
    string display_name
    string bio
    string photo_ref
  }
  PRIVACY_SETTINGS {
    enum last_seen
    enum photo
    enum phone
    enum group_invites
  }
  LINKED_DEVICE {
    string session_ref
    string name
    datetime last_active
  }
  KEPT_BACKUP {
    string backup_version
    string identity_key
    bytes locked_secrets
    bytes locked_keys
    datetime expires
  }
```

- **Phone lookup** is a keyed code that finds an account without storing the number in readable form. It helps if the database alone leaks. It does not protect against someone who also has the key.
- **SMS codes** are kept only as a hash, expire after 5 minutes and are deleted after use.
- **Contact matching** compares numbers in memory. Numbers that do not match are never written to disk or logs.

## Message formats

| Content | Matrix form |
|---|---|
| Text, photo, file, voice message, reply | Standard encrypted messages |
| Reaction | Whisprr Online format: the emoji is encrypted, while the link to the message is visible |
| Delivered signal | Whisprr Online encrypted device-to-device message |
| Delete for everyone | Standard removal |
| Pin, mute, archive | Standard per-user chat settings, visible to the server |

The delivered signal has the type `online.whisprr.delivered.v1`. For each chat it holds the server time of the latest message that has arrived and can be read, so one signal covers all earlier messages and a lost one is replaced by the next:

```json
{ "v": 1, "upTo": { "<chat ID>": 1798300000000 } }
```

It is sent only in chats that the person has accepted. A chat counts only signals from its own other member.

Custom formats use the product's own prefix and a version number, so old apps can ignore what they do not understand. The link in a reaction stays visible so that the server does not treat reactions as new messages and wake phones needlessly.

## Whisprr service API

JSON over HTTPS, versioned under `/v1`, and described in an OpenAPI file from which app code is generated. Requests use the session from the authentication service.

| Group | Main operations |
|---|---|
| `/v1/registration` | Request a code, verify it, get a login ticket, report that login is complete |
| `/v1/account` | View, change number, set PIN, delete |
| `/v1/web-deletion` | Delete an account without the app |
| `/v1/profile`, `/v1/usernames` | Edit own profile, check a name |
| `/v1/people/{username}` | Find someone by exact username. Returns the ID, name and username, never a phone number. 60 searches an hour |
| `/v1/chats/people`, `/v1/chats/{chat}/photo` | Name and username of the other person in up to 20 of the user's own chats, and their photo once both are in the chat |
| `/v1/contacts`, `/v1/contacts/match` | List, add, remove, match, erase matching data |
| `/v1/blocks`, `/v1/privacy` | Read and change |
| `/v1/presence` | Report activity, read last seen for allowed people |
| `/v1/devices` | Approve a browser with a one-time ticket; list, name and remove linked browsers, or remove all at once |
| `/v1/recovery` | Get one-time permission to start fresh, read the locked old copy, report that the recovery key was replaced or turned off |
| `/v1/media/cleanup` | Ask for the user's own deleted attachments to be removed |
| `/v1/reports` | File a report, view its outcome |
| `/internal/policy` | Used only by the policy module |
| `/staff/v1` | Used only by the staff console |

### Rules for every endpoint

- Errors use a stable code, a plain message and a request ID.
- Changes that could be repeated accept a unique key, so a retry has no extra effect.
- Limits apply by account, device, network address and, for SMS, phone number.
- Responses do not reveal whether a phone number is registered, except through contact matching, which is limited.
- Lists are returned in pages.

### If the policy check is unavailable

The policy module keeps recent answers briefly. If the Whisprr service is down, messages in existing chats continue, while new invitations and group additions are refused with "try again". This protects people's privacy settings without stopping conversations.
