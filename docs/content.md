# Adding your own content

Almost everything you meet in the game is data in `src/shared/content`. Change a file, run `npm test`, and play it with `npm run dev`. `tests/content.test.ts` checks every reference (a skill that doesn't exist, a missing icon, an unknown effect) and names the entry that is wrong.

Two rules keep saves and online games healthy: never rename the `id` of something players may already own, and always update server and browser together.

## A mission (event)

`events.json`. An event is a small story with choices. It appears once per run, in any of the areas listed.

```json
{
  "id": "lost_glove", "area": [0, 1], "title": "One glove", "art": "tent",
  "text": "A single red glove hangs from a branch. It is still warm.",
  "options": [
    { "id": "take", "text": "Take it.",
      "out": [
        { "w": 3, "text": "It fits, somehow.", "fx": [{ "k": "gear" }] },
        { "w": 1, "text": "The branch wants it back.", "fx": [{ "k": "hp", "v": -15 }] }
      ] },
    { "id": "pay", "text": "Leave 20 gold in its place.", "req": { "gold": 20 },
      "out": [{ "w": 1, "text": "Somewhere, a hand gets warmer.", "fx": [{ "k": "gold", "v": -20 }, { "k": "maxhp", "v": 2 }] }] }
  ]
}
```

- `w` is the weight of each outcome. With 3 and 1, the first happens three times out of four.
- `req` locks an option: `gold`, `item`, `prof`, `pers` (personality) or `species`. The last three are lists, and anyone in the party counts.
- `art` is any prop from `src/client/art/scenery.ts`.
- When the two players vote differently, luck decides between the two votes.

| Effect | What it does |
| --- | --- |
| `{"k":"gold","v":-20}` | Gold for the shared purse, positive or negative |
| `{"k":"hp","v":40}` `{"k":"mp","v":100}` | Percentage of health or mana, for everyone |
| `{"k":"xp","v":30}` | Experience for everyone (100 is a level) |
| `{"k":"maxhp","v":2}` | Permanent health for everyone |
| `{"k":"stat","id":"str","v":1}` | Permanent stat for the heroes: `str mag def res spd skl mov jump` |
| `{"k":"item","id":"pocion"}` `{"k":"take","id":"pocion"}` | Gives or takes one item |
| `{"k":"gear"}` | A random piece of equipment for this point of the run |
| `{"k":"flag","id":"met_owl","v":1}` | Remembers something for later in the run |
| `{"k":"fight"}` | An ambush starts |

## A profession

`professions.json`, plus its skills in `skills.json`, one passive in `traits.json` and one reaction in `reactions.json`.

- `aspect` is the weapon type: `filo` (edge) beats `alcance` (reach), reach beats `arcano` (arcane), arcane beats edge.
- `base` is level 1. `grow` is the chance in percent that each stat goes up on a level.
- `weapon` is the item it starts with, `start` the two skills it knows on day one, `skills` everything it can learn.
- To make it something to unlock, add an entry to `unlocks.json` with `"prof"` and give the profession `"unlock"`.
- Its clothes are drawn in `src/client/art/people.ts`. Without a drawing it wears a plain tunic.

Health around 18 to 26 and other stats between 2 and 8 fit the rest. One point of strength is one point of damage, so small steps matter.

## A skill

| Field | Meaning |
| --- | --- |
| `kind` | `attack`, `support` or `terrain` |
| `stat` | What it scales with: `weapon`, `str` or `mag` |
| `power`, `hits`, `crit` | Added damage, number of blows, added critical chance |
| `min`, `max` | Distance in tiles |
| `shape` | `single`, `cross`, `square`, `line`, `self1` or `self2` (around the user) |
| `target` | `enemy`, `ally`, `tile` or `self` |
| `el` | `fuego` fire, `hielo` ice, `rayo` lightning, `viento` wind, `tierra` earth, `luz` light, `sombra` shadow |
| `status`, `turns` | Effect it leaves, see `STATUS` in `src/shared/content.ts` |
| `push` | Tiles it pushes. To pull, use `"special": "pull"` |
| `ff` | Hurts your own side too |
| `special` | Behaviour written in `src/shared/combat.ts` (`dash`, `leap`, `trap`, `raise`, `sink`...) |

Elements react with the ground without extra work: fire burns grass and melts ice, ice freezes water, lightning runs through water, wind clears smoke.

## Equipment and sets

`items.json` holds weapons, headgear, clothes, charms and usable things. A piece joins a set with `"set": "id"`. Sets live in `sets.json`: `b2` is the bonus for two pieces, and `b3` is added on top with the third. Bonuses take `mods` (added), `mult` (multiplied, this is what makes a set explode), `dmg`, `critMult`, `el` and `flag` (`ignite`, `chill`, `radiant`, `reap` or `triple`, written in `combat.ts`).

## An enemy

`enemies.json`. `cost` is how much of the fight's budget it takes (2 is weak, 4 is tough), `w` how often it is picked, `area` where it lives. `ai` is its character: `flank` goes for the back, `assassin` for the weakest, `kite` and `sniper` keep their distance, `tank` stands in front, `caster` looks for groups, `healer` looks after its friends. Drawings are in `src/client/art/beasts.ts`.

Bosses need a turn of their own: see `bossTurn` in `content/bosses.ts`. Announce the big attack one turn before by pushing it to `b.tele`, so that players can always step away.

## A hand-made place

`content/places.ts`. A place is three small drawings in text: heights, ground and objects. The letters are in `TM` and `PM` at the end of `src/shared/mapgen.ts`.

```ts
parseMap('nieve',
  ['1111', '1221', '1111'],   // height of each tile
  ['ssss', 'spps', 'ssss'],   // s snow, p stone
  ['P..P', '..F.', '.B..'],   // P pine, F fire, B bench
  TM, PM, { dark: 0.5, weather: 'snow' })
```

## Icons, characters and music

- Icons are SVG files in `art/iconos`. Open one in Inkscape, save, and the game uses it. The file name is the icon's id.
- Characters are drawn by code, so any profession, species, hair and weapon combine. `npx tsx tools/export-art.ts` writes them all as PNG sheets and GIMP files with one layer per pose, ready to edit or reuse elsewhere.
- Tunes are written as numbers of a scale in `src/client/music/scores.ts`. The comment at the top explains the notation.
