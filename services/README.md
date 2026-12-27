# Services

| Folder | Contents |
|---|---|
| `whisprr/` | The Whisprr service: phone sign-in, profiles and usernames, linked browsers and recovery. TypeScript on Node.js, with PostgreSQL |
| `matrix/` | Settings for the message server, login server and gateway, the custom login pages, and the local system |
| `policy/` | The chat rules that the message server enforces, such as encryption that cannot be turned off. Python, loaded by Synapse |
| `e2e/` | Tests against the local system: sign-in with a real browser, the chat rules, and finding people |

## Run the local system

You need only Docker, on Linux or a Mac. Everything listens on this computer only.

```bash
cd services/matrix && ./dev.sh start
```

SMS is simulated. This shows the latest code:

```bash
./dev.sh code
```

`./dev.sh fresh` starts again from empty databases with new secrets. `./dev.sh stop` stops it.

## Tests

The service tests need a throwaway PostgreSQL on port 55433:

```bash
docker run -d --rm --name whisprr-test-db -e POSTGRES_PASSWORD=test -p 127.0.0.1:55433:5432 postgres:17-alpine -c max_connections=300
```

```bash
cd services/whisprr && npm ci && npm run check && npm test
```

The tests against the local system need the local system, Node.js 22.18 or newer, and Playwright with Chromium installed globally:

```bash
cd services/e2e && NODE_PATH=$(npm root -g) npm test
```

## Not ready for real users

- Profile photos are small and kept in the database. They move to object storage together with attachments (EP-11).
- SMS is simulated, and connections are not encrypted.
- The settings in `matrix/` are for local use. A hosted server needs its own.
