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
  /** The round call of a first round that one win decides: the library draws the single round's call. */
  single: 1,
  /** The round call of a round both sides decide with their draw limit reached: the library draws the final round's call. */
  final: 1,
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
  single: 0,
  final: 0,
  fight: 1,
  ko: 2,
  dko: 2,
  timeover: 2,
  win: 3,
  draw: 3,
};

/**
 * The [Action] messages the stock `action.zss` sends (`lifebarAction{spr: const(Msg...), 0; timeMul: N; top: 1}`),
 * in the order of that file. `group` is the constant's value in Ikemen GO's `common.const`
 * (the sprite `group, 0` of the lifebar's sheet), `timeMul` the factor of the time it holds.
 */
export const MESSAGE_KINDS = [
  { id: "firstAttack", group: 401, timeMul: 1 },
  { id: "counterHit", group: 402, timeMul: 1 },
  { id: "technical", group: 403, timeMul: 1 },
  { id: "reversal", group: 404, timeMul: 1 },
  { id: "parry", group: 423, timeMul: 1 },
  { id: "justDefend", group: 424, timeMul: 1 },
  { id: "danger", group: 405, timeMul: 2 },
  { id: "dizzy", group: 406, timeMul: 2 },
  { id: "guardBreak", group: 422, timeMul: 2 },
  { id: "partnerDown", group: 418, timeMul: 2 },
  { id: "combo3", group: 407, timeMul: 1 },
  { id: "combo5", group: 408, timeMul: 1 },
  { id: "combo10", group: 409, timeMul: 1 },
  { id: "combo15", group: 410, timeMul: 1 },
  { id: "combo20", group: 411, timeMul: 1 },
  { id: "combo25", group: 412, timeMul: 1 },
  { id: "winClutch", group: 425, timeMul: 3 },
  { id: "winPerfect", group: 415, timeMul: 3 },
  { id: "winHyper", group: 414, timeMul: 3 },
  { id: "winSpecial", group: 413, timeMul: 3 },
] as const;
export type MessageId = (typeof MESSAGE_KINDS)[number]["id"];

/** A message sent for a side: what it is and the tick it came at. */
export interface SentMessage {
  id: MessageId;
  startTick: number;
}

/** Ticks after which a message has long left the screen: it is no longer handed to the library (3 s of display at most, then its slide out). */
const MESSAGE_KEPT_TICKS = 900;

/** Sends a message for a side, forgetting the ones that left the screen long ago. */
export function sendMessage(
  controls: MatchControls,
  side: 0 | 1,
  id: MessageId,
  tick: number,
): void {
  const kept = controls.messages[side].filter(
    (message) => message.startTick >= tick - MESSAGE_KEPT_TICKS,
  );
  kept.push({ id, startTick: tick });
  controls.messages[side] = kept;
}

/** The ticks a held message stays: time times the stock multiplier (2 and 3), so about 15 to 45 s. */
export const HELD_MESSAGE_TICKS = 900;

const LIFE_MAX = 1000;
export const POWER_MAX = 3000;
/** Power a level takes (Ikemen GO's lifebars show levels of 1000). */
export const POWER_LEVEL = 1000;
const GAUGE_MAX = 1000;
const HIT_PERCENT = 20;
const COMBO_HIT_DAMAGE = 30;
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
  /** The damage the combo has done, in life points. */
  comboDamage: number;
  /** The tick the combo's hit count last changed at, `null` before any change: the counter and the text shake from it. */
  comboChangedTick: number | null;
}

export interface MatchControls {
  mode: TeamMode;
  size: number;
  sides: [SideControls, SideControls];
  seconds: number;
  noTimeLimit: boolean;
  round: number;
  winsNeeded: number;
  /** The game mode the lifebar shows its mode sections for ("" for none, "versus"...), and each side's wins in a row. */
  gameMode: string;
  winCounts: [number, number];
  /** What the mode sections show: the time so far, the match number, each side's score and AI level. */
  elapsedSeconds: number;
  matchNo: number;
  scores: [number, number];
  aiLevels: [number, number];
  /** The side the win call is for. */
  winner: 0 | 1;
  /** The call being played, and the tick it started at. */
  call: { name: CallName; startTick: number } | null;
  /** The [Action] messages sent for each side this round, in the order they came. */
  messages: [SentMessage[], SentMessage[]];
  /** Keep the messages on screen (for half a minute) instead of the lifebar's own time, to place them. */
  holdMessages: boolean;
  /** Until which tick each side's first fighter is in its hit reaction (0 when it was never hit). */
  hitUntil: [number, number];
}

/** What the opened lifebar has beyond life and power. */
export interface LifebarFeatures {
  guard: boolean;
  stun: boolean;
  redLife: boolean;
  /** Whether the lifebar has an `[Action]` section: without one Ikemen GO drops every message. */
  action: boolean;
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
    comboDamage: 0,
    comboChangedTick: null,
  };
}

/** A first open already looks like the middle of a match. */
export function defaultMatchControls(): MatchControls {
  const first = defaultSide(["Ayame", "Botan", "Chiyo", "Daigo"], 72, 1400);
  const second = defaultSide(["Emi", "Fuji", "Gen", "Hana"], 45, 600);
  first.roundsWon = 1;
  first.comboHits = 3;
  first.comboDamage = 90;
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
    gameMode: "",
    winCounts: [0, 0],
    elapsedSeconds: 0,
    matchNo: 1,
    scores: [0, 0],
    aiLevels: [0, 0],
    winner: 0,
    call: null,
    messages: [[], []],
    holdMessages: false,
    hitUntil: [0, 0],
  };
}

/** How long a fighter stays in its hit reaction after "Hit", in ticks: the trailing life waits for it. shortcut: a real reaction lasts as long as its animation; upgrade when the states can pick a move. */
export const HIT_REACTION_TICKS = 30;

/** Takes a fifth of a side's life, as the "Hit" button does, and puts its first fighter in its hit reaction from `tick`. */
export function hitSide(controls: MatchControls, side: 0 | 1, tick = 0): void {
  const life = controls.sides[side].life;
  controls.sides[side].life = Math.max(0, life - HIT_PERCENT);
  controls.hitUntil[side] = tick + HIT_REACTION_TICKS;
}

/** One more hit of the combo, 30 damage: the counter and the text shake from `tick`. */
export function newComboHit(
  controls: MatchControls,
  side: 0 | 1,
  tick: number,
): void {
  const own = controls.sides[side];
  own.comboHits += 1;
  own.comboDamage += COMBO_HIT_DAMAGE;
  own.comboChangedTick = tick;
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
    hit: 0,
  };
}

function fighterOf(
  controls: MatchControls,
  features: LifebarFeatures,
  side: 0 | 1,
  member: number,
  tick: number,
) {
  const own = controls.sides[side];
  const life = points(own.life, LIFE_MAX);
  // 0 lets the library infer a hit from a drop of life; 2 is the engine's "getting hit".
  let hit = 0;
  if (member === 0 && tick < controls.hitUntil[side]) hit = 2;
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
    hit,
  };
}

function sideOf(
  controls: MatchControls,
  features: LifebarFeatures,
  side: 0 | 1,
  tick: number,
) {
  const size = teamSize(controls);
  const own = controls.sides[side];
  const shown = controls.mode === "simul" || controls.mode === "tag" ? size : 1;
  const fighters = Array.from({ length: MAX_TEAM_SIZE }, (_, member) => {
    if (member >= shown) return emptyFighter();
    return fighterOf(controls, features, side, member, tick);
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

/** The library's `view.Message` of a message sent: a sprite of the lifebar's sheet, held for the stock time. */
function messageOf(message: SentMessage, hold: boolean) {
  const kind = MESSAGE_KINDS.find((candidate) => candidate.id === message.id);
  return {
    start: message.startTick,
    text: "",
    hasSprite: true,
    sprite: [kind?.group ?? 0, 0],
    hasAnim: false,
    anim: 0,
    notTop: false,
    time: hold ? HELD_MESSAGE_TICKS : 0,
    timeMul: kind?.timeMul ?? 1,
    hasFontNo: false,
    fontNo: 0,
    hasFontBank: false,
    fontBank: 0,
    hasFontAlign: false,
    fontAlign: 0,
    hasColor: false,
    color: [0, 0, 0, 0],
    refresh: 0,
  };
}

/** The ticks since the combo's hit count changed, that tick being 1; 0 before any change (no shake). */
function ticksSinceChange(changedTick: number | null, tick: number): number {
  if (changedTick === null || tick < changedTick) return 0;
  return tick - changedTick + 1;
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
    damage: own.comboDamage,
    x: 0,
    // The share of the life of what it hit (the other side's life cap).
    percent: (own.comboDamage / LIFE_MAX) * 100,
    changed: ticksSinceChange(own.comboChangedTick, tick),
  }));
  return {
    sides: [
      sideOf(controls, features, 0, tick),
      sideOf(controls, features, 1, tick),
    ],
    faces: Array.from({ length: PORTRAITS }, () => ({
      size: [faceSize, faceSize],
      axis: [...STAND_IN_AXIS],
      scl: 1,
    })),
    seconds: controls.noTimeLimit ? -1 : controls.seconds,
    round: controls.round,
    wins,
    winsNeeded: [controls.winsNeeded, controls.winsNeeded],
    // The limit of draw games is reached while the final round's call plays: that is
    // what makes the library draw it (system.go:1997).
    mode: controls.gameMode,
    winCounts: controls.winCounts,
    elapsedTicks: controls.elapsedSeconds * 60,
    matchNo: controls.matchNo,
    scores: controls.scores,
    aiLevels: controls.aiLevels,
    draws: 1,
    maxDraws: controls.call?.name === "final" ? [1, 1] : [-1, -1],
    persistRounds: false,
    combos,
    calls: callsOf(controls, tick),
    winner: controls.winner,
    winnerNames: winnerNames(controls),
    messages: controls.messages.map((side) =>
      side.map((message) => messageOf(message, controls.holdMessages)),
    ),
  };
}
