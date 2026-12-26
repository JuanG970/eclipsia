# Eclipsia

A two-player co-op tactics roguelike for phones, played in the browser. Isometric pixel art in a 3D world, team turns, small numbers and exact previews. Made as a Christmas gift for two siblings in 2026.

**Play:** open the page, type a name, tap *Create a room for two* and send the link. The other player opens it and joins. Alone, *Play solo* keeps everything in your browser and works with the server switched off once the page is loaded.

- A run crosses three places whose rooms change every time, each with a guardian at the end, and takes about an hour and a half. It is saved all the time, so you can stop anywhere.
- Between places there are refuges with a shop, a forge and a fire where you can leave the game open for as long as you like.
- Each of you brings a hero and a companion. The run ends when both heroes fall, and the echoes you earned open new things for the next one.
- On a computer it plays with the mouse, or with the keyboard: *How to play* has the list.

## Run it at home

You need Node 22 or newer.

```bash
npm install
npm run dev       # http://localhost:5199
```

```bash
npm run check     # types
npm test          # rules, sessions, content and a real server, about ten seconds
npm run sim 60    # bots play 60 runs and print how they went
npm run build     # the release, in dist/
```

## Where things are

| Folder | What it does |
| --- | --- |
| `src/shared` | Rules shared by server, browser and tests. No DOM, no Node. `combat.ts` (forecast and actions), `ai.ts`, `mapgen.ts`, `session.ts` (one campaign: lobby, exploring, battles, shops, votes) |
| `src/shared/content` | Everything you meet: JSON, plus `bosses.ts` and `places.ts` |
| `src/server` | `index.ts` (static files, the time lock, upgrade to WebSocket) and `rooms.ts` (room codes, seats, reconnection, saves on disk) |
| `src/client` | `game/` (battle and exploring controllers, director that plays events), `render/` (Three.js world), `ui/` (DOM menus), `art/` (pixel art drawn by code), `music/` (scores), `net.ts` (online and solo connections) |
| `art/iconos`, `art/ui` | Icons and frames in SVG, editable in Inkscape |
| `tests` | Rules, sessions, content references, a real server with real sockets, and bots that play whole runs |
| `tools` | Checks for the time lock and the export of characters to PNG and GIMP |

- [docs/hosting.md](docs/hosting.md): put it on a server, update it, back up the saves.
- [docs/content.md](docs/content.md): add missions, professions, skills, equipment, enemies and places.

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

## Credits

Code, drawings, words and music were made for this game. It stands on [Three.js](https://threejs.org), [ws](https://github.com/websockets/ws) and [Vite](https://vite.dev), and is set in Jacquard 24, Jersey 15 and Alegreya Sans.
