# PT-04: Phone login

Tests whether an SMS code entered in Whisprr Online's own screens can sign someone in to Matrix without extra steps. See the [result](../../docs/06-prototypes/pt-04-phone-login.md).

**Throwaway code.** SMS is simulated, accounts are held in memory, and the `/test` addresses have no protection. Do not expose it to a network.

## Run it

You need Docker with Compose, Node.js 22.18 or newer, and Playwright with Chromium installed globally.

```bash
./run.sh
```

This starts from empty databases, runs every scenario and shuts down. Ports 8008, 8080, 8081, 9000 and 55432 must be free. To leave the servers running:

```bash
KEEP=1 ./run.sh
```

Scenario 2a is expected to fail: it records that the standard page needs a tap.

## Contents

| Path | Purpose |
|---|---|
| `configure.mjs` | Creates new secrets and server settings for each run, in `.run/` (not committed) |
| `config/templates/` | Two replacement pages for the login server |
| `identity/server.ts` | Stand-in for the Whisprr service: codes, tickets, sessions |
| `tests/` | Stand-in for the Android app, and the scenarios |
