# PT-03: Recovery on a new phone

Throwaway test code (D-29). It is not the Whisprr Online app, and uses only invented people and messages. Results: [PT-03 result](../../docs/06-prototypes/pt-03-recovery.md).

## Run it

You need Linux, Docker, Node 22 or later with Playwright and Chromium, and a recent Rust toolchain.

```bash
./run.sh
```

It takes about 12 minutes, mostly to write 10,000 messages through the server. `COUNT=1000 ./run.sh` uses a short history instead.

## Contents

| Path | Purpose |
|---|---|
| `tests/run.ts` | Scenarios 1 and 3 to 13: recovery, replacing the key, starting fresh and attacks |
| `tests/history.ts` | Scenario 2: large history |
| `tests/standby.ts` | Scenarios 14 to 21: the stand-by device |
| `tests/steps.ts` | Steps shared by the scenarios, including the attack with a copy of the server's data |
| `../pt-02-qr-linking/web/` | The linked browser |
| `../shared/` | Servers, settings, login helper and the command-line stand-in for the Android app |

Servers listen only on this computer. Secrets are generated for each run and never committed.
