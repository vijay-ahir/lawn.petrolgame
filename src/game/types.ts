export type EnemyKind =
  | "scuttler" | "spitter" | "wasp" | "stag" | "queen"
  | "fizzer" | "hopper" | "snail" | "weaver" | "mole";

export type TankId = "windup" | "twin" | "boomer" | "sprinkler" | "longshot";

export type Phase = "menu" | "playing" | "paused" | "upgrade" | "travel" | "over";

export type UpgradeId = "damage" | "loader" | "barrel" | "tracks" | "hull" | "patch" | "pierce" | "boost";

export interface Upgrade {
  id: UpgradeId;
  name: string;
  effect: string;
}

export interface Snapshot {
  phase: Phase;
  score: number;
  best: number;
  newBest: boolean;
  level: number;
  /** Highest level ever reached; decides which tanks and gardens are open. */
  reached: number;
  tank: TankId;
  /** Garden chosen on the title screen. */
  startGarden: number;
  /** Side length of the ground on the next level. */
  nextSize: number;
  hp: number;
  maxHp: number;
  combo: number;
  comboLeft: number;
  left: number;
  total: number;
  /** 0 = just used, 1 = ready */
  boost: number;
  /** 0..1 of scatter-shot time remaining */
  scatter: number;
  boss: { name: string; hp: number } | null;
  banner: { id: number; title: string; sub: string; extra?: string } | null;
  choices: Upgrade[];
  muted: boolean;
  kills: number;
  bestCombo: number;
  touch: boolean;
}
