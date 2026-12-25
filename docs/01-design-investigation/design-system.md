# Design system

Values are taken from the images, not from design source files. Colours and control sizes are **measured**. Font sizes are **estimated** from capital-letter height, assuming the typeface is Inter. Confirm them against the original files if those become available.

## Character

Dark, calm and friendly: near-black surfaces, one bright lime accent, large tight headings, rounded shapes, and short conversational copy.

## Colours

| Role | Value | Where used |
|---|---|---|
| Background | `#101315` | All screens |
| Header background | `#0F1315` | Screens with a top bar |
| Surface | `#181D20` | Cards, fields, secondary buttons |
| Incoming bubble | `#20272A` | Chats |
| Accent (lime) | `#D9F982` | Primary buttons, sent bubbles, active items |
| Text on accent | `#131A11` | Button labels, sent messages |
| Primary text | `#F1F5F2` | Headings, names, incoming messages |
| Secondary text | `#A4B0B0` | Previews, times, descriptions |
| Placeholder text | `#96A2A4`, `#97A3A4` | Fields |
| Selected chip | `#283624` | Active filters |
| Profile card | `#273B2E` | Settings |
| Pinned card | `#1F3026` | Chats |
| Info note | `#20292A` | Settings screens |
| Dividers | `#2A3336` | Lists |
| Card and field borders | `#303A3E`, `#364347` | Cards, inputs |
| End call | `#E7687D` | Call screens |
| Missed call text | `#F3A4B6` | Call history |

Secondary text also appears as `#A8B4B4`, `#AAB5B4` and `#AEBBB9`. These are too close to be useful and should become one value (I-22).

Mist (mint) and Blush (pink) accents appear only as small dots, so their full palettes are undefined.

## Type

| Use | Estimated size | Weight |
|---|---|---|
| Page heading (01–05) | 40px | Bold |
| Settings section heading | 24px | Bold |
| Top bar title | 20px | Bold |
| List names, message text, buttons | 15px | Bold, regular, bold |
| Setting row title | 13px | Bold |
| Previews, fields, filter chips | 12–13px | Regular or bold |
| Section labels, usernames, chat status | 10–11px | Bold or regular |
| Times, navigation labels, setting descriptions | 10px | Regular or bold |

## Spacing and sizes

| Item | Measured |
|---|---|
| Side margin | 24px in sign-up, 20px in lists, 22px in settings |
| Main button height | about 46px |
| Sign-up field height | about 52px |
| Search field height | about 47px |
| Chats filter chip height | about 37px |
| Message field and send button | about 44px high |
| Call control | about 51px across |
| Call-back button | about 42px across |
| Toggle | about 38 × 22px |
| Checkbox | about 17px |
| Chats row spacing | 65px |

## Components

| Component | Screens | Variants shown |
|---|---|---|
| Button | 01–04, 11, 12 | Primary, secondary |
| Icon button | 02–05, 07–09, 14 | Plain, filled |
| Top bar | 06–20 | With back arrow, avatar or actions |
| Bottom navigation | 05, 14, 17 | Active, inactive |
| Text field | 02–08, 10, 11 | Empty, filled |
| Filter chip | 05, 13, 14 | Selected, unselected |
| Avatar | 04–12, 14–17 | Initials, symbol |
| Chat row | 05, 06 | Read, unread |
| Person row | 10–12 | Link, checkbox, role |
| Message bubble | 07–09, 20 | Sent, received, image |
| Reaction | 08, 09 | One emoji with count |
| Bottom sheet | 09 | Attachments |
| Media tile | 12, 13 | Photo |
| Call row | 14 | Outgoing, missed |
| Call control | 15, 16 | Default, end |
| Settings row | 17–19 | Link, menu, toggle |
| Info note | 17, 18 | Information |
| Theme and accent picker | 20 | Selected, unselected |

No component is shown in a pressed, disabled, loading or error state. Keyboard focus, essential on the web, is not specified.

## Accessibility

### Text contrast is good

Every sampled text and background pair passes the 4.5:1 minimum in WCAG 2.2 level AA.

| Pair | Contrast |
|---|---|
| Primary text on background | 17.0:1 |
| Text on lime button | 15.1:1 |
| Lime on background | 15.8:1 |
| Incoming message text | 13.8:1 |
| Missed call text | 9.6:1 |
| Secondary text on background | 8.4:1 |
| Setting description on card | 7.6:1 |
| Placeholder in field (lowest sampled) | 6.5:1 |

Lime text would not be readable on white, so the light theme needs its own accent value.

### Concerns

| Concern | Evidence | Suggested direction |
|---|---|---|
| Very small text | Times, navigation labels and descriptions are about 10px | Use at least 12px, and respect the user's text size |
| Faint field edges | Field borders are about 1.8:1 against the background; WCAG asks for 3:1 where the edge is needed to identify a control | Strengthen field borders |
| Faint "off" states | The fills of an off toggle and an empty checkbox are 1.7:1 and 1.5:1 against the card | Strengthen the outline or fill |
| Small touch areas | Filter chips are about 37px high; Android recommends 48dp | Extend the touch area, even if the visible size stays |
| Icon-only actions | Compose, attach, record, send, video and more have no text | Add accessible names and web tooltips |
| Unclear ticks | Delivered and read cannot be told apart | Define distinct states with text for screen readers |

Contrast on photos, gradients and the video call has not been assessed.
