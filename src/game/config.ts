import type { EnemyKind, TankId, Upgrade, UpgradeId } from "./types";

/* ------------------------------------------------------------- enemies --- */

export interface EnemyStats {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  score: number;
  colors: number[];
  /** First level this enemy shows up in. */
  from: number;
  /** How common it is. Bosses are 0: they are placed by the level plan. */
  weight: number;
}

export const ENEMIES: Record<EnemyKind, EnemyStats> = {
  scuttler: { name: "Scuttlers", hp: 20, speed: 4.3, radius: 0.85, damage: 10, score: 50, colors: [0xf03a2b, 0x1b1d26], from: 1, weight: 10 },
  spitter: { name: "Spitters", hp: 32, speed: 3.2, radius: 0.95, damage: 9, score: 80, colors: [0x8a45f5, 0xff7ad0], from: 2, weight: 5 },
  wasp: { name: "Wasps", hp: 18, speed: 7.4, radius: 0.8, damage: 9, score: 100, colors: [0xffc21a, 0x1b1d26], from: 3, weight: 5 },
  stag: { name: "Stags", hp: 110, speed: 2.7, radius: 1.35, damage: 22, score: 200, colors: [0xff8a1f, 0x2c3350], from: 4, weight: 2.4 },
  queen: { name: "The Queen", hp: 1700, speed: 2.1, radius: 2.3, damage: 26, score: 2000, colors: [0xd81b60, 0xffc62e], from: 5, weight: 0 },
  fizzer: { name: "Fizzers", hp: 26, speed: 5.4, radius: 0.85, damage: 20, score: 120, colors: [0xff6a1a, 0xffe14a], from: 6, weight: 4 },
  hopper: { name: "Hoppers", hp: 48, speed: 3, radius: 0.95, damage: 14, score: 140, colors: [0x59d13a, 0x2c7a24], from: 7, weight: 4 },
  snail: { name: "Snail tanks", hp: 150, speed: 1.5, radius: 1.45, damage: 20, score: 250, colors: [0x35c2b0, 0x8a5a34], from: 8, weight: 2.4 },
  weaver: { name: "Weavers", hp: 62, speed: 5, radius: 1, damage: 12, score: 180, colors: [0x3b4bd8, 0xffffff], from: 9, weight: 3.4 },
  mole: { name: "The Mole", hp: 2700, speed: 8.5, radius: 2.3, damage: 28, score: 4000, colors: [0x7a5138, 0xff9fb0], from: 10, weight: 0 },
};

export const BOSS_EVERY = 5;

/** The whole difficulty curve lives here. */
export function levelPlan(level: number) {
  const boss: EnemyKind | null = level % BOSS_EVERY ? null : level % (BOSS_EVERY * 2) ? "queen" : "mole";
  return {
    boss,
    count: boss ? Math.min(45, 3 + level * 3) : Math.min(70, 8 + level * 4),
    maxAlive: boss ? Math.min(18, 4 + level) : Math.min(28, 4 + level * 2),
    spawnGap: Math.max(0.32, 1.35 - level * 0.1),
    hp: 1 + (level - 1) * 0.13,
    speed: Math.min(1.6, 1 + (level - 1) * 0.04),
    damage: 1 + (level - 1) * 0.055,
    fireRate: Math.min(2.2, 1 + (level - 1) * 0.08),
    shotSpeed: Math.min(15, 8.5 + level * 0.4),
  };
}

/** Half-width of the ground. Every level is bigger than the last, up to a cap. */
export const arenaSize = (level: number) => Math.min(41, 13 + level * 2);

export const LEVEL_NOTES: Record<number, string> = {
  1: "Scuttlers are digging up the lawn",
  2: "Spitters shoot from a distance",
  3: "Wasps swoop over cover",
  4: "Stags charge. Sidestep them",
  5: "The Queen is here",
  6: "Fizzers explode. Shoot them early",
  7: "Hoppers land where the ring shows",
  8: "Snail tanks lob bombs over cover",
  9: "Webs slow you. Boost to break free",
  10: "The Mole strikes from below",
};

/* --------------------------------------------------------------- tanks --- */

export interface TankSpec {
  id: TankId;
  name: string;
  about: string;
  /** Level that has to be reached to unlock it. */
  unlock: number;
  hull: number;
  speed: number;
  reload: number;
  damage: number;
  barrels: number;
  shellSpeed: number;
  shellLife: number;
  shellSize: number;
  shellColor: number;
  pierce: number;
  /** Blast radius, 0 for plain shells. */
  splash: number;
  /** Seconds a hit slows a bug for. */
  slow: number;
  colors: { main: number; light: number; dark: number; accent: number };
}

export const TANKS: TankSpec[] = [
  {
    id: "windup", name: "Wind-Up", about: "Steady all-rounder", unlock: 1,
    hull: 100, speed: 1, reload: 0.2, damage: 10, barrels: 1, shellSpeed: 32, shellLife: 0.95, shellSize: 1, shellColor: 0xfff08a,
    pierce: 0, splash: 0, slow: 0, colors: { main: 0x2458e0, light: 0x4a80ff, dark: 0x173a9c, accent: 0xffc62e },
  },
  {
    id: "twin", name: "Twin Tin", about: "Two quick barrels, thin hull", unlock: 2,
    hull: 85, speed: 1.14, reload: 0.17, damage: 7.4, barrels: 2, shellSpeed: 34, shellLife: 0.85, shellSize: 0.8, shellColor: 0xd8ff7a,
    pierce: 0, splash: 0, slow: 0, colors: { main: 0x2f8a3a, light: 0x58bd52, dark: 0x1c5a2a, accent: 0xf4f7ff },
  },
  {
    id: "boomer", name: "Boomer", about: "Exploding shells, slow and tough", unlock: 4,
    hull: 135, speed: 0.86, reload: 0.52, damage: 27, barrels: 1, shellSpeed: 25, shellLife: 0.95, shellSize: 1.7, shellColor: 0xffa04a,
    pierce: 0, splash: 2.9, slow: 0, colors: { main: 0xc92f2f, light: 0xf0594a, dark: 0x7d1a22, accent: 0x343a46 },
  },
  {
    id: "sprinkler", name: "Sprinkler", about: "Short-range water jet that slows bugs", unlock: 6,
    hull: 115, speed: 1.06, reload: 0.07, damage: 5, barrels: 1, shellSpeed: 27, shellLife: 0.46, shellSize: 0.95, shellColor: 0x9be8ff,
    pierce: 1, splash: 0, slow: 0.9, colors: { main: 0x0f9aa8, light: 0x3fd0d4, dark: 0x0a5c6b, accent: 0xff8fb8 },
  },
  {
    id: "longshot", name: "Longshot", about: "Heavy bolts that skewer a whole line", unlock: 8,
    hull: 95, speed: 1, reload: 0.62, damage: 58, barrels: 1, shellSpeed: 54, shellLife: 0.7, shellSize: 1.5, shellColor: 0xf0b3ff,
    pierce: 5, splash: 0, slow: 0, colors: { main: 0x5f36c9, light: 0x8f63f5, dark: 0x371a80, accent: 0x7df9ff },
  },
];

export const tankSpec = (id: TankId) => TANKS.find((t) => t.id === id) ?? TANKS[0];

/* ------------------------------------------------------------- gardens --- */

export const LEVELS_PER_GARDEN = 2;

export const GARDENS = [
  { name: "Front Lawn", about: "Mown grass and a watchful gnome", ground: "#6fb84c", edge: "#f5f3ea" },
  { name: "Veggie Patch", about: "Giant carrots in ploughed soil", ground: "#8a5a38", edge: "#e8792b" },
  { name: "Pumpkin Yard", about: "Hay bales under autumn trees", ground: "#c9a04a", edge: "#e06a1c" },
  { name: "Stone Garden", about: "Raked sand and cherry blossom", ground: "#e2d3ae", edge: "#f59ab5" },
  { name: "Snow Garden", about: "Icy ground, so your tank slides", ground: "#e6f1fb", edge: "#7fb2e6" },
];

/** Keeps counting past the last garden; use `% GARDENS.length` for the theme. */
export const gardenIndex = (level: number) => Math.floor((level - 1) / LEVELS_PER_GARDEN);
export const gardenLevel = (index: number) => index * LEVELS_PER_GARDEN + 1;

/* ------------------------------------------------------------ upgrades --- */

export const UPGRADES: (Upgrade & { max: number })[] = [
  { id: "damage", name: "Bigger shells", effect: "+30% damage", max: 6 },
  { id: "loader", name: "Fast loader", effect: "+20% fire rate", max: 5 },
  { id: "barrel", name: "Extra barrel", effect: "+1 shell per shot", max: 3 },
  { id: "tracks", name: "Greased tracks", effect: "+12% top speed", max: 4 },
  { id: "hull", name: "Thicker hull", effect: "+30 max hull, repairs 30", max: 5 },
  { id: "patch", name: "Patch kit", effect: "Repairs 60 hull now", max: 99 },
  { id: "pierce", name: "Skewer rounds", effect: "Shells pass through +1 bug", max: 3 },
  { id: "boost", name: "Tight spring", effect: "Boost recharges 25% faster", max: 3 },
];

/** Upgrades handed out, in order, when a run starts in a later garden. */
export const HEAD_START: UpgradeId[] = ["damage", "loader", "barrel", "hull", "damage", "loader", "hull", "tracks"];
