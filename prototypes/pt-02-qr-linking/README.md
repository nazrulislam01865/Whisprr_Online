# PT-02: QR linking and full history

Throwaway test code (D-26). It is not the Whisprr Online app, and uses only invented people and messages. Results: [PT-02 result](../../docs/06-prototypes/pt-02-qr-linking.md).

## Run it

You need Linux, Docker, Node 22 or later with Playwright and Chromium, and a recent Rust toolchain.

```bash
./run.sh
```

It takes about 30 minutes, mostly to write 50,000 messages through the server. `COUNT=2000 ./run.sh` uses a short history instead. Scenario 13 is expected to fail: it shows a fault in the official library.

## Contents

| Path | Purpose |
|---|---|
| `web/` | Minimal page that shows a QR code, loads history and stores it in the browser |
| `tests/run.ts` | Scenarios 1 to 5, 12 and 13: linking and attacks |
| `tests/history.ts` | Scenarios 6 to 11: full history, phone off, and removing browsers |
| `tests/linking.ts` | Linking steps shared by the scenarios |
| `../shared/` | Servers, settings, login helper and the command-line stand-in for the Android app |

Servers listen only on this computer. Secrets are generated for each run and never committed.
