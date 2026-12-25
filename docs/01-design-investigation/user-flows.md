# User flows

The designs are static images, so the links between screens are **inferred** from labels and icons. Dashed boxes are destinations the designs refer to but do not include.

## Navigation map

```mermaid
flowchart TD
  S01[01 Welcome] --> S02[02 Phone sign-in] --> S03[03 Code verification] --> S04[04 Profile setup] --> S05[05 Chats]
  S05 --> S06[06 Search]
  S05 --> S07[07 Direct chat]
  S05 --> S08[08 Group chat]
  S05 --> S10[10 New chat]
  S05 <--> S14[14 Calls]
  S05 <--> S17[17 Settings]
  S05 <--> PEOPLE[People tab]
  S08 --> S09[09 Attachment sheet]
  S07 --> S09
  S08 --> S12[12 Group info] --> S13[13 Shared media]
  S10 --> S07
  S10 --> S11[11 New group] --> S08
  S14 --> S15[15 Voice call]
  S14 --> S16[16 Video call]
  S07 --> S16
  S15 <--> S16
  S17 --> S18[18 Privacy]
  S17 --> S19[19 Notifications]
  S17 --> S20[20 Appearance]
  S17 --> PROFILE[Profile]
  S13 --> VIEWER[Media viewer]
  S14 --> PICKER[New call picker]
  S08 --> GCALL[Group call]
  classDef missing stroke-dasharray:5 5
  class PEOPLE,PROFILE,VIEWER,PICKER,GCALL missing
```

The bottom navigation has four tabs: Chats, Calls, People and Settings. It appears only on screens 05, 14 and 17.

## Sign-up

```mermaid
flowchart LR
  A[Get started] --> B[Enter number] --> C[Receive SMS code] --> D{Code correct?}
  D -->|Yes| E[Name and photo] --> F[Chats]
  D -->|No| G[Error and retry]
  C --> H[Resend code]
  C -->|Wrong number| B
  classDef missing stroke-dasharray:5 5
  class G,H missing
```

Not designed: retry and resend, returning users who already have a profile, and signing in on the web (G-11, G-14).

## Send a message

```mermaid
flowchart LR
  A[Open chat] --> B{What to send?}
  B -->|Text| C[Type] --> S[Send]
  B -->|Photo, camera or file| D[Attachment sheet] --> P[Preview and caption] --> S
  B -->|Voice| V[Record and review] --> S
  S --> T[Double tick shown]
  S --> X[Failed, retry]
  classDef missing stroke-dasharray:5 5
  class P,V,X missing
```

The double tick's meaning, delivered or read, is not defined (G-16).

## Create a group

1. From Chats, tap compose to open New chat.
2. Tap "New group".
3. Enter a name and select people.
4. Tap "Create group". The new group chat presumably opens.

"Add people" in Group info has no picker of its own; reusing the New group list is the likely intent.

## Make or receive a call

```mermaid
flowchart LR
  A[Tap call] --> R[Ringing] --> K{Answered?}
  I[Incoming call] --> K
  K -->|Yes| C[Voice or video call] --> E[End]
  K -->|No| M[Missed or unanswered]
  M --> H[Call history]
  E --> H
  classDef missing stroke-dasharray:5 5
  class R,I,M missing
```

Only the connected calls and call history are designed (G-03). "Silence unknown callers" on screen 18 adds a further case: the call does not ring but still appears in history.

## Change a setting

Settings opens Privacy, Notifications or Appearance. No Save button is shown, so changes presumably apply at once. How settings follow a user between Android and web needs a decision. Only the Notifications group labelled "On this device" is clearly per device.
