# Android app

| Module | Contents |
|---|---|
| `app/` | Screens and features. Development builds also hold the [phone tests](../../tools/phone-tests/README.md) |
| `connector/` | The only part that knows Matrix and the Whisprr service |

Colours, type and spacing come from `design/tokens/`. After changing them, run `node design/tokens/generate.mjs`. Every text is in `strings.xml`, never in the code.

## Build and test

You need Java 21 and the Android SDK. For a phone:

```bash
./gradlew :app:assembleDebug
```

For an emulator on an Intel or AMD computer, add `-Pabi=x86_64`. The tests need no phone, and draw every screen into `app/build/pictures`:

```bash
./gradlew :app:testDebugUnitTest :connector:testDebugUnitTest :app:lintDebug
```

Development builds reach only the servers on your own computer, over USB. Release builds cannot connect anywhere yet.
