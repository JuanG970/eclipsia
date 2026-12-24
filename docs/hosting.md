# Hosting the game

One Node process serves the page, the WebSocket and the saves. It needs no database. Two players use a few megabytes; a 512 MB server is plenty.

## Build

```bash
npm ci
npm test
npm run build      # leaves everything in dist/
```

`dist/` is the whole release: `server.js` (one file, no `node_modules`), `game/`, `teaser/` and `check-lock.mjs`. Copy that folder to the server.

## Run

| Variable | Default | Meaning |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `3100` | Port |
| `DATA_DIR` | `./data` | Where the saved campaigns live. Keep it outside the release folder |

A systemd unit, with the release in `/opt/eclipsia/current`:

```ini
[Unit]
Description=Eclipsia
After=network.target

[Service]
WorkingDirectory=/opt/eclipsia/current
ExecStart=/usr/bin/node server.js
Environment=HOST=127.0.0.1 PORT=3100 DATA_DIR=/var/lib/eclipsia
DynamicUser=yes
StateDirectory=eclipsia
MemoryMax=512M
Restart=always

[Install]
WantedBy=multi-user.target
```

Put a web server with TLS in front. With Caddy this is all it takes, WebSockets included:

```
game.example.com {
	reverse_proxy 127.0.0.1:3100
}
```

HTTPS matters: phones only let secure pages keep the screen awake during a fight.

## Update

1. Unpack the new release next to the old one and point `current` at it.
2. Restart the service. Rooms are saved on the way out and phones reconnect by themselves in a few seconds, even in the middle of a fight.
3. Keep the previous folder. Going back is the same two steps.

Always replace `server.js` and `game/` together, because both contain the rules.

## Saves

`DATA_DIR/campaigns/CODE.json` is one campaign: a line with version and checksum, then the state. `CODE.json.bak` is the save before that one, used if the last is damaged. To back up, copy the folder. To move a campaign to another server, copy its file. Solo games live in the browser of the phone that plays them.

## The time lock

`build.mjs` compiles the opening time into the server. Before that moment it only gives out the countdown page, and rooms are closed. No setting changes it; a different time means a new build. `node check-lock.mjs https://your-address`, run from the release folder, asks for every file of the game through several addresses and says whether anything gets out.
