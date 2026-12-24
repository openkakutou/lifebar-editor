// Copied from lifebar-viewer-web v0.14.0 (src/elements/lifebar-elements.ts), see .vibe/decisions/015.
// What a lifebar file is made of, read from its sections: the elements the
// Elements section lists (a section, or one player's half of a section the
// players share) and the sprites each names. Where an element is drawn is
// not computed here -- the library composes the lifebar -- but found in the
// list it answers, by those sprites (see `drawnBoundsOfSprites`).
import type { LifebarDocument, LifebarSection } from "../lifebar/document.ts";
import {
  MESSAGE_KINDS,
  type SentMessage,
  type TeamMode,
} from "../preview/match-state.ts";

export interface SpriteRef {
  /** Where the reference is written: the entry's key and line. */
  key: string;
  line: number;
  group: number;
  image: number;
}

export interface LifebarElement {
  /** The section's own name, as written. */
  name: string;
  /** 1-indexed line of the section's header. */
  line: number;
  /** The player (or team) whose half of a shared section this is, `null` for a section that is not split. */
  player: 1 | 2 | 3 | 4 | null;
  /** Whether the halves are a team's (`team1.` keys of `[Action]` and `[Combo]`) rather than a player's (`p1.`). */
  team: boolean;
  /** The team mode a `Simul`, `Turns` or `Tag` section is for, `null` for the plain ones. */
  mode: Exclude<TeamMode, "single"> | null;
  sprites: SpriteRef[];
}

const PLAYER_KEY = /^p([1-4])\./i;
const TEAM_KEY = /^team([1-2])\./i;
const SPRITE_KEY = /(^|\.)spr$/i;
const MODE_PREFIX = /^(simul|turns|tag)(_[34]p)?\s+/i;

/** The player (`p1.pos`) or team (`team2.pos`) a key is written for, `null` for a key both share. */
export function ownerOfKey(key: string): number | null {
  const player = key.match(PLAYER_KEY);
  if (player !== null) return Number(player[1]);
  const team = key.match(TEAM_KEY);
  if (team !== null) return Number(team[1]);
  return null;
}

const playerOf = ownerOfKey;

function spriteOf(key: string, value: string, line: number): SpriteRef | null {
  if (!SPRITE_KEY.test(key)) return null;
  const match = value.match(/^\s*(-?\d+)\s*,\s*(-?\d+)/);
  if (match === null) return null;
  return { key, line, group: Number(match[1]), image: Number(match[2]) };
}

function modeOf(name: string): LifebarElement["mode"] {
  const match = name.trim().match(MODE_PREFIX);
  if (match === null) return null;
  return match[1].toLowerCase() as Exclude<TeamMode, "single">;
}

function elementsOf(section: LifebarSection): LifebarElement[] {
  const players = new Set<number>();
  for (const entry of section.entries) {
    const player = playerOf(entry.key);
    if (player !== null) players.add(player);
  }
  const base = {
    name: section.name.trim(),
    line: section.line,
    mode: modeOf(section.name),
  };
  const team = section.entries.some((entry) => TEAM_KEY.test(entry.key));
  const owners: (number | null)[] = [...players].sort();
  if (owners.length === 0) owners.push(null);

  return owners.map((player): LifebarElement => {
    const sprites: SpriteRef[] = [];
    for (const entry of section.entries) {
      const owner = playerOf(entry.key);
      if (owner !== null && owner !== player) continue;
      const sprite = spriteOf(entry.key, entry.value, entry.line);
      if (sprite !== null) sprites.push(sprite);
    }
    return {
      ...base,
      player: player as LifebarElement["player"],
      team: team && player !== null,
      sprites,
    };
  });
}

/** Every element of the document, in file order. */
export function listElements(document: LifebarDocument): LifebarElement[] {
  return document.sections.flatMap(elementsOf);
}

/**
 * An `[Action]` half also draws the messages its side shows, each a sprite of the
 * lifebar's sheet that the section does not name: the sprites of those messages
 * are what outlines it and what a click or a drag finds.
 */
export function withMessageSprites(
  element: LifebarElement,
  messages: readonly [readonly SentMessage[], readonly SentMessage[]],
): LifebarElement {
  if (!element.team || element.player === null) return element;
  if (element.name.trim().toLowerCase() !== "action") return element;
  const side = element.player === 1 ? 0 : 1;
  const sprites = messages[side].flatMap((message) => {
    const kind = MESSAGE_KINDS.find((candidate) => candidate.id === message.id);
    if (kind === undefined) return [];
    return [{ key: "message", line: 0, group: kind.group, image: 0 }];
  });
  return { ...element, sprites: [...element.sprites, ...sprites] };
}

/** The sprites an element names, as "group,image". */
export function spriteKeysOf(element: LifebarElement): Set<string> {
  return new Set(element.sprites.map((s) => `${s.group},${s.image}`));
}

/** A `Simul`, `Turns` or `Tag` section is drawn only in its own mode. */
export function elementShownInMode(
  element: LifebarElement,
  mode: TeamMode,
): boolean {
  return element.mode === null || element.mode === mode;
}

/** What the lifebar has beyond life and power: guard and stun bars, red life. */
export function detectFeatures(document: LifebarDocument): {
  guard: boolean;
  stun: boolean;
  redLife: boolean;
  action: boolean;
} {
  const names = document.sections.map((s) => s.name.toLowerCase());
  const redLife = document.sections.some((section) =>
    section.entries.some((entry) => /(^|\.)red\./i.test(entry.key)),
  );
  return {
    guard: names.some((name) => name.endsWith("guardbar")),
    stun: names.some((name) => name.endsWith("stunbar")),
    redLife,
    action: names.some((name) => name.trim() === "action"),
  };
}

/**
 * The scale the lifebar draws a face at (`p1.face.scale` of its `Face`
 * section, the first number), 1 when it says none: it tells how big a
 * portrait the lifebar was made for.
 */
export function detectFaceScale(document: LifebarDocument): number {
  const face = document.sections.find(
    (section) => section.name.trim().toLowerCase() === "face",
  );
  const entry = face?.entries.find(
    (candidate) => candidate.key.trim().toLowerCase() === "p1.face.scale",
  );
  if (entry === undefined) return 1;
  const scale = Number.parseFloat(entry.value.trim());
  if (!(scale > 0)) return 1;
  return scale;
}
