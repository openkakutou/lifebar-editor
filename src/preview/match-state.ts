// Copied from lifebar-viewer-web v0.14.0 (src/preview/match-state.ts), see .vibe/decisions/015.
// What the page says a match looks like -- the controls beside the preview --
// and its translation into the library's `view.State` (plain values the
// composer turns into a draw list; `view/state.go` in the lifebar library).
// Nothing here knows a lifebar's layout: only what is on screen.
import { STAND_IN_AXIS } from "./stand-in.ts";

export type TeamMode = "single" | "simul" | "turns" | "tag";

/** The way a round was won, in the library's order (Ikemen GO's win types). */
export const WIN_KINDS = [
  "normal",
  "special",
  "hyper",
  "cheese",
  "time",
  "throw",
  "suicide",
] as const;
export type WinKind = (typeof WIN_KINDS)[number];

/** The calls a lifebar can announce, with the library's call number. */
const CALLS = {
  round: 1,
  fight: 2,
  ko: 3,
  dko: 4,
  timeover: 5,
  win: 6,
  draw: 7,
} as const;
export type CallName = keyof typeof CALLS;

/** The slot of the state's calls a call goes in: round, fight, KO, then win. */
const CALL_SLOT: Record<CallName, number> = {
  round: 0,
  fight: 1,
  ko: 2,
  dko: 2,
  timeover: 2,
  win: 3,
  draw: 3,
};

const LIFE_MAX = 1000;
export const POWER_MAX = 3000;
/** Power a level takes (Ikemen GO's lifebars show levels of 1000). */
export const POWER_LEVEL = 1000;
const GAUGE_MAX = 1000;
const HIT_PERCENT = 20;
export const MAX_TEAM_SIZE = 4;
const PORTRAITS = 16;

export interface SideControls {
  /** The names of the team's members, by slot of the side. */
  names: string[];
  /** Percent of the life cap. */
  life: number;
  /** Points, 0 to `POWER_MAX`. */
  power: number;
  guard: number;
  stun: number;
  /** Percent of the life cap; shown never under the life itself. */
  redLife: number;
  roundsWon: number;
  winKind: WinKind;
  perfect: boolean;
  comboHits: number;
}

export interface MatchControls {
  mode: TeamMode;
  size: number;
  sides: [SideControls, SideControls];
  seconds: number;
  noTimeLimit: boolean;
  round: number;
  winsNeeded: number;
  /** The side the win call is for. */
  winner: 0 | 1;
  /** The call being played, and the tick it started at. */
  call: { name: CallName; startTick: number } | null;
}

/** What the opened lifebar has beyond life and power. */
export interface LifebarFeatures {
  guard: boolean;
  stun: boolean;
  redLife: boolean;
}

function defaultSide(
  names: string[],
  life: number,
  power: number,
): SideControls {
  return {
    names,
    life,
    power,
    guard: 100,
    stun: 100,
    redLife: 0,
    roundsWon: 0,
    winKind: "normal",
    perfect: false,
    comboHits: 0,
  };
}

/** A first open already looks like the middle of a match. */
export function defaultMatchControls(): MatchControls {
  const first = defaultSide(["Ayame", "Botan", "Chiyo", "Daigo"], 72, 1400);
  const second = defaultSide(["Emi", "Fuji", "Gen", "Hana"], 45, 600);
  first.roundsWon = 1;
  first.comboHits = 3;
  first.redLife = 85;
  second.redLife = 60;
  return {
    mode: "single",
    size: 2,
    sides: [first, second],
    seconds: 47,
    noTimeLimit: false,
    round: 2,
    winsNeeded: 2,
    winner: 0,
    call: null,
  };
}

/** Takes a fifth of a side's life, as the "Hit" button does. */
export function hitSide(controls: MatchControls, side: 0 | 1): void {
  const life = controls.sides[side].life;
  controls.sides[side].life = Math.max(0, life - HIT_PERCENT);
}

function teamSize(controls: MatchControls): number {
  if (controls.mode === "single") return 1;
  return Math.min(Math.max(controls.size, 1), MAX_TEAM_SIZE);
}

/** Percent of a cap, in points. */
function points(percent: number, max: number): number {
  return Math.round((percent / 100) * max);
}

function emptyFighter() {
  return {
    name: "",
    life: 0,
    lifeMax: 0,
    power: { value: 0, max: 0 },
    sheet: 0,
    guard: { on: false, points: 0, max: 0 },
    stun: { on: false, points: 0, max: 0 },
    redLife: 0,
    redLifeOn: false,
  };
}

function fighterOf(
  controls: MatchControls,
  features: LifebarFeatures,
  side: 0 | 1,
  member: number,
) {
  const own = controls.sides[side];
  const life = points(own.life, LIFE_MAX);
  return {
    name: own.names[member] ?? "",
    life,
    lifeMax: LIFE_MAX,
    power: { value: own.power, max: POWER_MAX },
    // The portrait sheet of slot k of side s is the layout's player 2k+s.
    sheet: member * 2 + side,
    guard: {
      on: features.guard,
      points: points(own.guard, GAUGE_MAX),
      max: GAUGE_MAX,
    },
    stun: {
      on: features.stun,
      points: points(own.stun, GAUGE_MAX),
      max: GAUGE_MAX,
    },
    redLife: Math.max(life, points(own.redLife, LIFE_MAX)),
    redLifeOn: features.redLife,
  };
}

function sideOf(
  controls: MatchControls,
  features: LifebarFeatures,
  side: 0 | 1,
) {
  const size = teamSize(controls);
  const own = controls.sides[side];
  const shown = controls.mode === "simul" || controls.mode === "tag" ? size : 1;
  const fighters = Array.from({ length: MAX_TEAM_SIZE }, (_, member) => {
    if (member >= shown) return emptyFighter();
    return fighterOf(controls, features, side, member);
  });
  const members = Array.from({ length: MAX_TEAM_SIZE }, (_, member) => ({
    name: member < size ? (own.names[member] ?? "") : "",
    sheet: member * 2 + side,
  }));
  return {
    team: { mode: controls.mode, size },
    fighters,
    sharedPower: controls.mode === "simul" || controls.mode === "tag",
    members,
    out: 0,
  };
}

function callsOf(controls: MatchControls, tick: number) {
  const calls = Array.from({ length: 4 }, () => ({ call: 0, elapsed: 0 }));
  if (controls.call === null) return calls;
  const slot = CALL_SLOT[controls.call.name];
  calls[slot] = {
    call: CALLS[controls.call.name],
    elapsed: Math.max(0, tick - controls.call.startTick),
  };
  return calls;
}

function winnerNames(controls: MatchControls): string[] {
  return controls.sides[controls.winner].names.slice(0, teamSize(controls));
}

/**
 * The library's `view.State` for these controls at a tick, as plain values
 * ready for JSON; `faceSize` is the side of the portraits, in their own pixels.
 */
export function buildMatchState(
  controls: MatchControls,
  features: LifebarFeatures,
  tick: number,
  faceSize: number,
) {
  const wins = controls.sides.map((own) =>
    Array.from({ length: own.roundsWon }, () => ({
      type: WIN_KINDS.indexOf(own.winKind),
      perfect: own.perfect,
    })),
  );
  const combos = controls.sides.map((own) => ({
    shown: own.comboHits >= 2,
    hits: own.comboHits,
    damage: own.comboHits * 30,
    x: 0,
  }));
  return {
    sides: [sideOf(controls, features, 0), sideOf(controls, features, 1)],
    faces: Array.from({ length: PORTRAITS }, () => ({
      size: [faceSize, faceSize],
      axis: [...STAND_IN_AXIS],
      scl: 1,
    })),
    seconds: controls.noTimeLimit ? -1 : controls.seconds,
    round: controls.round,
    wins,
    winsNeeded: [controls.winsNeeded, controls.winsNeeded],
    combos,
    calls: callsOf(controls, tick),
    winner: controls.winner,
    winnerNames: winnerNames(controls),
  };
}
