# Eclipsia

A two-player co-op tactics roguelike for phones, played in the browser. Isometric pixel art, team turns, small numbers, exact previews. A Christmas gift, so this repository is **deliberately incomplete until it opens**.

## What is here and what is not

This is the real engine: combat rules, enemy AI, map generator, sessions, networking, saves, rendering, touch controls and tests. It is the same code that runs the game.

The surprise stays out until the unlock (2026-12-26 01:00 UTC): story, events, companions, bosses, enemies, equipment sets, hand-made places, music and the final drawings. In their place there is sample content (`Sample set A`, `Boss A`, flat shapes for sprites), which is why it looks plain and the balance is off. That is on purpose.

| Folder | What it does |
| --- | --- |
| `src/shared` | Rules shared by server, browser and tests. No DOM, no Node. `combat.ts` (forecast and actions), `ai.ts`, `mapgen.ts`, `session.ts` (one campaign: lobby, exploring, battles, shops, votes) |
| `src/shared/content` | Data in JSON plus two small scripts (`bosses.ts`, `places.ts`). Placeholders for now |
| `src/server` | `index.ts` (static files, the time lock, upgrade to WebSocket) and `rooms.ts` (room codes, seats, reconnection, saves on disk) |
| `src/client` | `game/` (battle and exploring controllers, director that plays events), `render/` (Three.js world), `ui/` (DOM menus), `net.ts` (online and solo connections) |
| `tests` | Rules, sessions, content references, a real server with real sockets, and bots that play whole runs |

## Run it

```bash
npm install
npm run check     # types
npm test          # about ten seconds
npm run sim 60    # bots play 60 runs and print how they went
npm run dev       # http://localhost:5199, sample content
```

The production server compiles the unlock time in. Before that moment it only serves the countdown page.

More in [docs/hosting.md](docs/hosting.md) (put it on a server) and [docs/content.md](docs/content.md) (add missions, professions, skills, equipment, enemies and places).

## How it works

- The server owns the truth. A client sends one intention (`{a:'move', u, x, y}`), `Session.handle` checks it and returns an error or a list of events plus the new public state. Clients animate the events and then adopt the state.
- The forecast the player sees and the damage the server applies come from the same function, `forecast()`.
- Each seat has a private token kept in the phone. A dropped connection has 15 seconds before the other player may move the absent player's units, and the seat waits for as long as it takes.
- Saves are one JSON file per campaign with a checksum, an atomic rename and the previous copy.

## Glossary

The visible text is English; internal ids are Spanish.

| Id | Meaning | Id | Meaning |
| --- | --- | --- | --- |
| `espadachin` | swordfighter | `filo` / `alcance` / `arcano` | edge / reach / arcane (weapon types) |
| `arquero` | archer | `fuego` `hielo` `rayo` | fire, ice, lightning |
| `guardian` | guardian | `viento` `tierra` | wind, earth |
| `hechicero` | mage | `luz` `sombra` | light, shadow |
| `explorador` | ranger | `ecos` | echoes, the currency kept between runs |
| `sanador` | healer | `pocion` | potion |
| `picaro` | rogue | `bosque` `ruinas` `grieta` | forest, ruins, rift |
| `alquimista` | alchemist | `nieve` `mercado` `posada` | snow village, market, inn |
