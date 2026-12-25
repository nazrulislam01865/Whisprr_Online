# System overview

## Components

```mermaid
flowchart TB
  subgraph Devices
    A[Android app]
    W[Web app]
  end
  subgraph Whisprr Online servers
    GW[Gateway]
    AUTH[Matrix Authentication Service]
    SYN[Synapse message server]
    POL[Policy module]
    WS[Whisprr service]
    PUSH[Push gateway]
    STAFF[Staff console]
    DB[(PostgreSQL)]
  end
  subgraph Outside services
    SMS[SMS providers]
    FCM[Firebase and Web Push]
    OBJ[(Object storage)]
  end
  A --> GW
  W --> GW
  GW --> AUTH
  GW --> SYN
  GW --> WS
  STAFF --> WS
  AUTH -->|login check| WS
  SYN --- POL
  POL -->|allowed?| WS
  SYN --> PUSH --> FCM
  FCM -.-> A
  FCM -.-> W
  WS --> SMS
  SYN --> OBJ
  WS --> OBJ
  AUTH --> DB
  SYN --> DB
  WS --> DB
```

The three services share one PostgreSQL system, but each has its own database and login.

## Responsibilities

| Component | Does | Does not |
|---|---|---|
| Android app | Encrypts, decrypts, stores and searches messages; links browsers | Send readable messages or the recovery key to any server |
| Web app | Encrypts and decrypts messages as a linked device | Create accounts |
| Gateway | Ends TLS, limits request rates, routes traffic, serves the web app | Log message bodies or phone numbers |
| Matrix Authentication Service | Issues and ends sessions, supports QR linking | Know phone numbers or codes |
| Synapse | Stores and delivers encrypted messages and attachments; stores encrypted key backups | Hold keys that open messages |
| Policy module | Applies group and contact rules inside Synapse | Keep its own data |
| Whisprr service | Identity, profiles, contacts, privacy, presence, safety, media clean-up | Handle message content, except messages a user reports |
| Push gateway | Passes "something new" signals to Firebase and browsers | Send names or message text |
| Staff console | Report review and account actions | Offer any access to private chats |

## The Whisprr service

One application with clear internal modules, instead of many small services. Modules call each other through defined interfaces, so one can be separated later if it needs to scale.

| Module | Purpose |
|---|---|
| Identity | Phone numbers, SMS codes, registration PIN, one-phone rule, account deletion |
| Directory | Usernames, display names, bios, photos |
| Contacts | Contact list, optional matching, invitation links, blocks |
| Policy | Answers "is this allowed?" for chats, groups, visibility and invitations |
| Presence | "Active now" and last seen, filtered by privacy settings |
| Devices | Names and limits of linked browsers; ends inactive links |
| Media clean-up | Removes attachments whose messages were deleted |
| Safety | Reports, cases, account actions, appeals, action records |

**Suggested technology:** TypeScript on Node.js, sharing data types with the web app. The policy module is written in Python because Synapse requires it.

## Closed network

- Synapse is set to refuse all other servers, using an empty `federation_domain_whitelist`. Its documentation recommends this setting (S-38). The federation port is also closed at the firewall.
- Public rooms, guest access and Synapse's own user search are turned off.
- Server names and the domain part of user IDs cannot easily be changed later, so the product's domain must be chosen before the first real account.

## User identifiers

Each account has a random, permanent Matrix ID, such as `@u7k2m9x4:whisprr.example`. Phone numbers and usernames are linked to it in the Whisprr service. Users can therefore change either without losing chats, and message records never contain a phone number.

## Outside services

| Service | Receives | If it fails |
|---|---|---|
| SMS providers | Phone number and code | Switch to the second provider |
| Firebase Cloud Messaging | Device token and an opaque signal | Messages arrive when the app is next opened |
| Browser push services | The same, encrypted for the browser | The same |
| Object storage | Encrypted attachments; profile and group photos | Text still works; attachments wait |
