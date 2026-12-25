# Apps

## Shared approach

Both apps follow the same layers:

| Layer | Responsibility |
|---|---|
| Screens | Display and input, using shared design tokens |
| Features | Chats, messages, groups, people, settings, recovery |
| Data | Local storage, sync and queued actions |
| Connectors | Matrix library and Whisprr service client |

- **Matrix stays behind one connector.** Features use Whisprr Online's own terms, such as "chat" and "message". Replacing or updating the library affects one place (R-14).
- **Local first.** Screens read from local storage. Sync updates it in the background, so the app opens and works offline.
- **Design tokens** for colour, type and spacing come from one source and are generated for both platforms. They fix the contrast and text size problems found in Phase 1.
- **Text** is kept in language files, ready for Bangla.

## Android

| Area | Choice |
|---|---|
| Language and screens | Kotlin, Jetpack Compose |
| Messaging and encryption | Matrix Rust library, through its Kotlin package |
| Local database | SQLite, encrypted, with the key held in Android Keystore |
| Search | Local full-text index in the encrypted database, tested with Bangla |
| Background work | WorkManager for uploads and retries |
| Notifications | Firebase Cloud Messaging; the app fetches and decrypts the message |
| QR scanning | Camera, with permission requested on first use |

**When a push arrives,** the app fetches the message, decrypts it and shows a notification. If it cannot finish in time, it shows "New message". Message text appears only if the user has turned previews on.

**System behaviour:** the Back action closes sheets first, then screens. Screens support large text, TalkBack and touch areas of at least 48dp.

## Web

| Area | Choice |
|---|---|
| Language and screens | TypeScript, React |
| Messaging and encryption | Matrix web library with its encryption component |
| Local storage | IndexedDB, with persistent storage requested |
| Offline shell and push | Service worker |
| Several open tabs | One tab does the syncing; the others follow it |

| Width | Layout |
|---|---|
| 1024px and above | Chat list beside the open chat, with an optional details panel |
| 640 to 1023px | Chat list beside the open chat, details as an overlay |
| Below 640px | A message explaining that the Android app is needed on phones (AS-12) |

- History loads newest first, and older messages load as the user scrolls or in the background.
- If the browser clears its storage, the user links again and history returns.
- Every action works by keyboard, with a visible focus outline.
- **Web search covers names only at launch** (L-10).

## Offline behaviour

| Action | While offline |
|---|---|
| Read loaded messages, search on Android | Works |
| Send text or an attachment, react, delete | Queued, then sent in order |
| Change a profile, privacy or group setting | Unavailable, with an explanation |
| Block someone | Applied on the device at once, then sent |

## Screens to design

Phase 1 found many missing screens. This architecture confirms the need for: username setup, message requests, linked devices, QR linking on both sides, history loading progress, recovery key setup and entry, security code comparison, blocked people, reporting, account deletion, wide web layouts, and all empty, error and offline states.
