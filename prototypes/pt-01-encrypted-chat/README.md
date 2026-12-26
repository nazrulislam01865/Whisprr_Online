# PT-01: Encrypted chat, native and web

Throwaway test code (D-20). It is not the Whisprr Online app, and uses only invented people and messages. Results: [PT-01 result](../../docs/06-prototypes/pt-01-encrypted-chat.md).

## Run it

You need Linux, Docker, Node 22 or later with Playwright and Chromium, and a recent Rust toolchain.

```bash
./run.sh
```

The first build takes several minutes, and the group test about seven more. `SIZE=20 ./run.sh` uses a small group instead.

## Contents

| Path | Purpose |
|---|---|
| `native/` | Command-line stand-in for the Android app, using the library beneath the official Kotlin package |
| `web/` | Minimal page using the official Matrix web library |
| `tests/run.ts` | Scenarios 1 to 8 and 10 |
| `tests/group.ts` | Group of 256 |
| `../shared/` | Servers, settings and login helper, also used by PT-04 |

Servers listen only on this computer. Secrets are generated for each run and never committed.
