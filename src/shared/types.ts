export type Stat = 'hp' | 'mp' | 'str' | 'mag' | 'def' | 'res' | 'spd' | 'skl' | 'mov' | 'jump';
export type Stats = Record<Stat, number>;
export type Aspect = 'filo' | 'alcance' | 'arcano';
export type Element = 'fuego' | 'hielo' | 'rayo' | 'viento' | 'tierra' | 'luz' | 'sombra';
export type Terrain = 'grass' | 'dirt' | 'stone' | 'sand' | 'snow' | 'water' | 'ice' | 'wood' | 'bridge' | 'crystal' | 'moss' | 'ash' | 'rift' | 'carpet' | 'void';
export type Prop = 'tree' | 'pine' | 'bush' | 'rock' | 'crystal' | 'pillar' | 'crate' | 'bloom' | 'shroom' | 'chest' | 'chestOpen' | 'seal' | 'sealOff' | 'fire' | 'lantern' | 'table' | 'stall' | 'house' | 'fence' | 'barrel' | 'xmas' | 'hole' | 'well' | 'bench' | 'statue' | 'glowtree' | 'arch' | 'bed' | 'anvil' | 'snowman' | 'trap' | 'tent' | 'shelf' | 'gifts' | 'bigshroom' | 'cart' | 'rockets';
export type Surface = 'fire' | 'poison' | 'smoke';
export interface Tile { h: number; t: Terrain; o?: Prop; ohp?: number; s?: Surface; st?: number; br?: boolean }
export type Biome = 'nieve' | 'bosque' | 'mercado' | 'ruinas' | 'posada' | 'grieta';
export interface GameMap { w: number; h: number; tiles: Tile[]; biome: Biome; dark?: number; weather?: 'none' | 'snow' | 'rain' | 'spores' | 'motes' | 'ash'; /** strings of lights: from one tile to another */ strings?: number[][] }
export interface Pt { x: number; y: number }

export type StatusId = 'burn' | 'poison' | 'wet' | 'frozen' | 'slow' | 'guard' | 'haste' | 'bless' | 'shield' | 'mark' | 'taunt' | 'stun' | 'regen' | 'root' | 'acid' | 'cheer' | 'used';
export interface Status { id: StatusId; n: number; p?: number }

export type Slot = 'weapon' | 'head' | 'body' | 'charm';
export interface Item { uid: string; id: string; up?: number }
export interface ItemDef {
  id: string; name: string; desc: string; kind: 'weapon' | 'head' | 'body' | 'charm' | 'use';
  icon: string; price: number; tier: number; aspect?: Aspect; stat?: 'str' | 'mag'; might?: number; hit?: number; crit?: number;
  min?: number; max?: number; mods?: Partial<Record<Stat | 'crit' | 'eva', number>>; set?: string; el?: Element; heals?: number;
  use?: { heal?: number; mp?: number; cure?: boolean; revive?: boolean; status?: StatusId; turns?: number; throwDmg?: number; el?: Element };
}
export interface SetBonus { mods?: Partial<Record<Stat | 'crit' | 'eva', number>>; mult?: Partial<Record<Stat, number>>; dmg?: number; critMult?: number; el?: Element; flag?: string; text: string }
export interface SetDef { id: string; name: string; color: string; desc: string; b2: SetBonus; b3: SetBonus }

export interface SkillDef {
  id: string; name: string; desc: string; prof: string; kind: 'attack' | 'support' | 'terrain'; stat: 'str' | 'mag' | 'weapon';
  power: number; mult?: number; hits?: number; /** extra blows from a twist, on top of whatever speed gives */ bites?: number; el?: Element; min: number; max: number; shape: 'single' | 'cross' | 'square' | 'line' | 'self1' | 'self2' | 'diamond' | 'fork';
  target: 'enemy' | 'ally' | 'tile' | 'self'; mp: number; push?: number; st?: string; status?: StatusId; turns?: number; sp?: number;
  heal?: number; sure?: boolean; ff?: boolean; special?: string; thrown?: boolean; icon: string; crit?: number; enemyOnly?: boolean; /** needs two people and a full gauge */ duo?: boolean;
}
export interface TwistDef { id: string; name: string; desc: string; icon: string; needs: 'range' | 'power' | 'hit' | 'plain' | 'single' | 'help'; max?: number; power?: number; push?: number; status?: StatusId; turns?: number; /** one more hit, each of them this strong */ bites?: number }
export interface TraitDef { id: string; name: string; desc: string; prof: string }
export interface ProfDef {
  id: string; name: string; desc: string; aspect: Aspect; base: Partial<Stats>; grow: Partial<Stats>; weapon: string;
  skills: string[]; passive: string; reaction: string; start: string[]; /** another way to begin, for whoever has seen the first one */ alt: { name: string; desc: string; start: string[] }; unlock?: number; colors: string[];
}
export interface SpeciesDef { id: string; name: string; desc: string; mods: Partial<Stats>; trait: string }

export interface Look { species: string; skin: number; hair: number; hairColor: number; c1: number; c2: number; hat?: string }
export type Pronoun = 'el' | 'ella' | 'elle';
export interface HeroDef { name: string; pronoun: Pronoun; look: Look; prof: string; personality: string; background: string; /** starts with the profession's second calling */ alt?: boolean }

export interface Unit {
  id: string; name: string; team: 0 | 1; owner: number; kind: 'hero' | 'comp' | 'enemy' | 'npc';
  prof: string; species: string; aspect: Aspect; look?: Look; sprite?: string; pronoun?: Pronoun; personality?: string; comp?: string; /** lost the last fishing contest */ boot?: boolean; /** what somebody made them wear until the next fight is over */ silly?: string; /** snowballs that they have slept through */ flakes?: number;
  lvl: number; xp: number; base: Stats; hp: number; mp: number;
  x: number; y: number; f: number;
  gear: Partial<Record<Slot, Item>>;
  skills: string[]; known: string[]; uses: Record<string, number>; /** twists learned for each skill */ mods?: Record<string, string[]>; passives: string[]; reaction?: string; knownReactions: string[];
  st: Status[]; moved: boolean; acted: boolean; down: boolean; prev?: { x: number; y: number; f: number } | null;
  ai?: string; boss?: boolean; elite?: boolean; phase2?: boolean; size?: number; flags?: Record<string, number>; trust?: number; gold?: number; big?: number;
}

export type Objective =
  | { k: 'rout' } | { k: 'boss'; id: string } | { k: 'survive'; turns: number } | { k: 'seals'; total: number } | { k: 'escape'; x: number; y: number };
export interface Telegraph { by: string; tiles: Pt[]; dmg: number; el?: Element; push?: number; st?: StatusId; name: string; /** hurts its own side too */ all?: boolean }
export interface Battle {
  turn: number; phase: 0 | 1; obj: Objective; cond?: string; challenge?: { id: string; ok: boolean }; ended: number[];
  tele: Telegraph[]; reward: { gold: number; xp: number }; kind: 'fight' | 'elite' | 'boss'; result?: 'win' | 'lose'; downs: number; /** what the veteran of an elite fight brings with it, and which one it is */ lead?: { k: string; u: string; /** the turn it leaves on, once it is running */ t?: number; /** what it carries, when it isn't the usual */ g?: number; /** something of theirs that it took last time */ it?: Item }; /** what each player had to their name when it began */ from?: Record<number, Record<string, number>>; /** the first hero to go down */ fell?: string; /** how each hero went down, the last time */ falls?: Record<number, string>; /** what each of them said on the way in */ words?: (string | null)[]; turnStartedAt?: number; /** marked tiles that a boss fight asks the party to stand on */ spots?: Pt[]; /** somebody the guardian is holding: only one of the other player's (or anybody else, when `two` is false) can free them, by standing next to them */ hold?: { u: string; two: boolean; dmg: number; /** how much more it has to take this turn to let go by itself */ left?: number; /** how often whoever is stuck has wriggled */ wr?: number }; /** players who already cheered in this fight */ cheered?: number[]; /** the last turn in which each thing that only counts once did count */ once?: Record<string, number>; /** what each player has to manage in this fight without the other one knowing, and their numbers when it began */ secret?: { id: string; k: number; o: number }[]; /** whose blow was the latest to finish somebody off */ by?: number; /** enemies that may return */ back?: { id: string; lvl: number; twin: number }[];
}

export type Ev =
  | { e: 'move'; u: string; path: Pt[]; f: number } | { e: 'face'; u: string; f: number } | { e: 'act'; u: string; skill: string; x: number; y: number; name?: string; f: number; el?: Element }
  | { e: 'dmg'; u: string; n: number; crit?: boolean; hp: number; el?: Element | 'fall' | 'poison' } | { e: 'miss'; u: string } | { e: 'heal'; u: string; n: number; hp: number } | { e: 'mp'; u: string; mp: number }
  | { e: 'st'; u: string; id: StatusId; on: boolean; n?: number } | { e: 'push'; u: string; x: number; y: number; fall: number; void?: boolean } | { e: 'down'; u: string } | { e: 'die'; u: string } | { e: 'up'; u: string; hp: number }
  | { e: 'tile'; x: number; y: number; tile: Tile; why?: string } | { e: 'say'; u: string; text: string; /** how long to hold it back, in ms */ late?: number } | { e: 'phase'; p: 0 | 1; turn: number } | { e: 'banner'; text: string; sub?: string; kind?: string }
  | { e: 'spawn'; unit: Unit } | { e: 'tele'; list: Telegraph[] } | { e: 'float'; u: string; text: string; color?: string } | { e: 'toast'; text: string; /** what a player reads instead, when it is about them */ own?: Record<number, string>; icon?: string; keep?: string; /** ms to wait */ late?: number } | { e: 'back'; p: number; text: string } | { e: 'reply'; p: number; k: string; text?: string } | { e: 'cast'; u: string; ms: number; x: number; y: number } | { e: 'catch'; u: string; x: number; y: number; cm: number; name: string; line: string; gold?: number } | { e: 'scene' } | { e: 'photo'; /** only for the ones after a guardian, so that nobody sees the same one twice */ id?: number; /** whose idea it was; -1 when nobody had to ask */ p: number; ms: number; /** what each of them has to say about it */ said?: { who: string; text: string }[]; /** where to put a lantern, only for the picture */ prop?: Pt }
  | { e: 'point'; p: number; id: string; opt: string }
  | { e: 'snap'; /** both of them are ready: the countdown starts now */ ms: number } | { e: 'prank'; p: number; k: string; /** they had it coming */ big?: boolean } | { e: 'shake'; n: number } | { e: 'fx'; k: string; x: number; y: number } | { e: 'cine'; lines: { who?: string; text: string }[]; focus?: string; /** the painting of an encounter, once they have chosen */ pic?: { art: string; after: string; mood: string }; /** what they got */ note?: string } | { e: 'emote'; u: string; k: string } | { e: 'ping'; x: number; y: number; p: number }
  | { e: 'snow'; u: string; to: string; hit: boolean } | { e: 'five'; u: string; by: string } | { e: 'duel'; win: number; ms: (number | null)[]; luck?: boolean; /** the other phone was asleep */ gone?: boolean; text: string } | { e: 'wriggle'; u: string } | { e: 'spots'; list: Pt[] } | { e: 'hold'; u: string; /** freed, or squeezed */ end?: 'free' | 'hurt'; by?: string } | { e: 'duo'; u: string; by: string; skill: string };

export interface Exit { x: number; y: number; to: string; dir: number; label: string }
export interface Npc { id: string; name: string; x: number; y: number; f: number; look?: Look; prof?: string; sprite?: string; role: string; /** made of snow */ snow?: boolean }
export interface Scene { id: string; map: GameMap; exits: Exit[]; npcs: Npc[]; name: string; kind: RoomKind; cleared: boolean; starts: Pt[] }
export type RoomKind = 'start' | 'fight' | 'elite' | 'event' | 'treasure' | 'camp' | 'boss' | 'refuge' | 'shop';
export interface RoomNode { id: string; gx: number; gy: number; kind: RoomKind; links: string[]; visited: boolean; cleared: boolean; seen: boolean; scene?: Scene; event?: string; /** a detour that there's no time for anymore */ shut?: boolean; /** a campfire that nobody has sat down at yet */ lit?: boolean }
export interface Floor { area: number; rooms: RoomNode[] }

export interface PromptOption { id: string; text: string; note?: string; locked?: string; tag?: string }
export interface Prompt { id: string; kind: 'event' | 'travel' | 'depart' | 'final'; title: string; text: string; art?: string; options: PromptOption[]; votes: (string | null)[]; data?: any; by?: number; /** nothing to think about: whoever hasn’t answered in a few seconds says yes */ easy?: boolean; /** what each of them could say on the way in, and what they have said */ words?: string[][]; said?: (string | null)[]; /** they want different things: the first to tap when the lantern lights up decides */ duel?: { at: number; ms: number; taps: (number | null)[] } }
export interface Pending { id: string; player: number; unit: string; kind: 'level' | 'camp' | 'relic' | 'dare'; options: { id: string; k: string; v: string; name: string; desc: string; icon: string }[]; title: string; /** the one the other player is pointing at */ tip?: string }
export interface Run {
  /** the last ordinary fight: what it asked for and who was in it */ last?: { obj: string; foes: string[] };
  n: number; seed: number; rng: number; area: number; place: 'refuge' | 'dungeon'; diff: number; solo: boolean; gold: number; bag: Item[]; flags: Record<string, number>;
  units: Unit[]; floor: Floor | null; room: string; scene: Scene; battle: Battle | null; prompt: Prompt | null; pending: Pending[]; journal: string[]; shop: Record<string, { item: Item; price: number; sold?: boolean; /** made to order: only one of these may be bought */ order?: boolean }[]>;
  /** how full the shared gauge is, up to 100 */ spark?: number; /** how often each of them has asked to see something else */ again?: number[]; /** who has held up a hand after the last move for two */ five?: { at: number; by: boolean[]; /** whose order it was, and which move */ who?: number; sk?: string; /** the other one said the same thing at the same time */ jinx?: boolean; /** ms that go by before anybody gets to see it */ wait?: number; /** since when the first hand has been up there */ up?: number }; /** wrapped presents that nobody has opened yet */ gifts?: Gift[]; /** the last refuge where they sat down to dinner */ ate?: number; /** what they have dared each other to do before the next refuge */ dares?: Dare[]; /** the last line each of them had in the water */ lines?: Record<number, { from: number; cm?: number }>; /** the kinds of enemy that show up this time in this area */ cast?: string[]; /** the way chosen into this area */ road?: string; /** keepsakes found in this run */ kept?: string[]; /** what they promised before setting out */ vows?: string[]; /** an enemy that got away with their gold, and will be back */ ran?: { id: string; gold: number; /** something of theirs that it took along */ item?: Item }; /** the set that people talk about tonight */ word?: string; /** stories told by the fire, kept until everyone has chosen */ tales?: { who: string; text: string }[]; seenEvents: string[]; stats: { kills: number; dmg: number; best?: number; turns: number; rooms: number; time: number; /** ms with somebody at the controls */ played?: number; /** what each player did, for the awards at the end */ by?: Record<number, Record<string, number>> }; uid: number; talk: Record<string, number>;
}
export interface Gift { id: string; from: number; to: number; at: string; item?: Item; note?: string; /** bought wrapped, so not even the one who gives it knows what it is */ blind?: boolean; shakes?: number }
export interface Dare { by: number; to: number; id: string; /** the count when it began */ at: number; end?: 'done' | 'lost' }
export interface PlayerSlot { name: string; token: string; hero: HeroDef | null; comp: string | null; ready: boolean; online?: boolean; resting?: boolean; /** away for so long that choices no longer wait for them */ gone?: boolean; /** wants to give up this run */ quit?: boolean; /** wants another run */ again?: boolean; /** their phone has gone quiet, a moment ago */ dozing?: boolean; /** how things were when their phone went quiet */ left?: { at: number; gold: number; rooms: number; taken: number; kills: number; moves: number } }
export interface EndInfo { win: boolean; ending?: string; title: string; text: string; ecos: number; stats: Run['stats']; area: number; /** the blows that ended it */ how?: string[]; /** what each of them said on the way in */ words?: (string | null)[]; /** how often each of them let go of the light */ let?: number[]; awards?: { p: number; name: string; why: string }[]; /** when it began, by the clock on the wall */ from?: number; /** keepsakes found in this run */ keeps?: string[]; /** vows kept */ vows?: string[]; /** presents that nobody got to open */ gifts?: Gift[]; /** what this run opened up, in words */ news?: string[]; /** who is holding the light, and whether the village has it back */ glow?: boolean[]; lit?: boolean; /** whose fault it was, according to each of them: their own, the other one’s, or nobody’s in here */ blame?: (number | null)[]; /** what came of comparing the two */ fault?: string; /** what knocked them down */ by?: string }
/** One line in the book of nights. */
export interface Night { n: number; at: number; diff: number; area: number; who: { name: string; look: Look; prof: string }[]; /** how it ended, if it was a win */ ending?: string; /** what finished them off */ by?: string; vows?: number }
export interface Campaign {
  v: number; code: string; created: number; updated: number; solo: boolean; players: (PlayerSlot | null)[]; diff: number; /** promises for the next run */ vows?: string[]; /** whose idea each promise was */ vowBy?: Record<string, number>;
  meta: { ecos: number; unlocks: string[]; runs: number; wins: number; endings: string[]; /** enemies met in the last run */ met?: string[]; /** keepsakes found so far */ keeps?: string[]; /** what each player has fished */ fish?: Record<number, { n: number; best: number; name: string; boots?: number }>; /** pairs of sets that somebody has worn together */ blends?: string[]; /** how many of their stories each companion has told */ tales?: Record<string, number>; /** who took the blame for the last night, and how */ guilty?: number; sorry?: boolean; /** who found each of them first, and when */ mixes?: Record<string, { p: number; at: number }>; /** what people say is turning up tonight */ word?: string; /** the enemy that ended the last night, and whose night it ended */ foe?: { id: string; who: string }; /** what they call their moves for two */ names?: Record<string, string>; /** vows kept in a win, and the hardest difficulty it was done on, from 1 */ kept?: Record<string, number>; /** professions and companions they have won with, and the hardest difficulty, from 1 */ won?: Record<string, number>; /** encounters already seen, the latest at the end */ seen?: string[]; /** the farthest area reached, from 1 */ far?: number; /** every night they went out, the latest at the end */ book?: Night[]; /** who went out last, and how it went */ past?: { name: string; look: Look; prof: string; award?: string; area: number; win: boolean }[] }; stage: 'lobby' | 'run' | 'end'; run: Run | null; end: EndInfo | null; chat: { p: number; text: string }[]; rev: number;
}

/** In a fight, `at` names the turn an order belongs to (a late copy must not spend the next one) and `go` is the tile to walk to first. */
export type Action =
  | { a: 'hero'; hero: HeroDef } | { a: 'comp'; comp: string; any?: boolean /* take another one if that one is spoken for */ } | { a: 'ready'; v: boolean } | { a: 'diff'; v: number } | { a: 'unlock'; id: string } | { a: 'again' }
  | { a: 'walk'; u: string; x: number; y: number; from?: Pt } | { a: 'use'; x: number; y: number } | { a: 'talk'; npc: string } | { a: 'exit'; to: string } | { a: 'back'; to: string }
  | { a: 'move'; u: string; x: number; y: number; at?: string } | { a: 'undo'; u: string; at?: string } | { a: 'act'; u: string; skill: string; x: number; y: number; go?: Pt; at?: string } | { a: 'item'; u: string; uid: string; x: number; y: number; go?: Pt; at?: string }
  | { a: 'interact'; u: string; x: number; y: number; go?: Pt; at?: string } | { a: 'wait'; u: string; f: number; at?: string } | { a: 'end'; at?: string }
  | { a: 'vote'; id: string; opt: string; /** which of the words goes with it */ say?: number } | { a: 'rumor'; v: string } | { a: 'sorry'; v: boolean } | { a: 'other'; id: string } | { a: 'wriggle' } | { a: 'blame'; v: number } | { a: 'pick'; id: string; opt: string; /** who puts it on, when it is a piece of gear */ to?: string } | { a: 'equip'; u: string; uid: string } | { a: 'unequip'; u: string; slot: Slot } | { a: 'loadout'; u: string; skills: string[]; reaction?: string }
  | { a: 'buy'; shop: string; uid: string } | { a: 'sell'; uid: string } | { a: 'upgrade'; uid: string } | { a: 'bagUse'; u: string; uid: string } | { a: 'chat'; text: string; /** so that the same message is never said twice */ k?: string } | { a: 'emote'; k: string } | { a: 'ping'; x: number; y: number } | { a: 'rest'; v: boolean } | { a: 'abandon'; v?: boolean } | { a: 'without' } | { a: 'vow'; id: string } | { a: 'reply'; v: number } | { a: 'point'; id: string; opt: string }
  | { a: 'clap' } | { a: 'glow'; on?: boolean; /** without waiting for the other one */ now?: boolean } | { a: 'photo' } | { a: 'posed'; /** the other one is taking too long */ now?: boolean } | { a: 'prank'; k: string } | { a: 'duel'; /** ms between the light and the tap, -1 when they tapped too soon, nothing to say that time is up */ ms?: number } | { a: 'snow'; u?: string } | { a: 'hat'; u: string; hat?: string } | { a: 'fish'; /** how long the player took to pull; nothing when they cast */ ms?: number } | { a: 'toss'; u: string; who: string; x: number; y: number; go?: Pt; at?: string } | { a: 'wrap'; uid: string; note?: string } | { a: 'unwrap'; id: string } | { a: 'shake'; id: string } | { a: 'parcel' } | { a: 'dinner' } | { a: 'name'; skill: string; text: string };
