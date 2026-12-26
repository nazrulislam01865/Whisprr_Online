# Phone tests

Runs the PT-01 to PT-04 checks on a real Android phone, with the servers on your own computer. The phone talks to them only through the USB cable. Use only made-up phone numbers: no SMS is sent.

## Before the first run

1. Install Docker Desktop and open it.
2. Install the two other tools:

   ```bash
   brew install node
   ```

   ```bash
   brew install --cask android-platform-tools
   ```

3. On the phone, open Settings, About phone, and tap **Build number** seven times. Then turn on **USB debugging** in Developer options.
4. Connect the phone with the USB cable and tap **Allow**.
5. The phone needs a screen lock, a password manager and Chrome.

## Running

From this folder, with the path of the app file:

```bash
./run.sh ~/Downloads/whisprr-phone-tests.apk
```

The app opens on the phone tests. Run the parts in order. To try the app itself, tap **Leave the phone tests** at the bottom, and get the simulated SMS code with `../../services/matrix/dev.sh code`. Each says what to do. The last needs an hour in which the phone is not touched. Leave the cable connected and the window open.

Results appear on the phone and in `.run/report.txt`. They contain no keys or real messages.

## On an emulator

`emulator.sh` runs the same parts with a program in place of the person. GitHub does this on every push. It does not replace the phone: the camera, screen lock, password manager and long pause need a real one.
