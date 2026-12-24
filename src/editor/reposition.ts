// What dragging an element of the preview changes in the file: the `pos` of
// the element (see .vibe/decisions/016), by whole units of the lifebar's own
// space. Pure: where the pointer is, which entry holds the position and how a
// new one is written are answered here, and the shell does the editing.
import type { LifebarDocument } from "../lifebar/document.ts";

/** The width of the lifebar's space when it says none: Ikemen GO's 320 x 240. */
const DEFAULT_LOCALCOORD_WIDTH = 320;

const POSITION = /^(\s*)(-?\d+)(\s*,\s*)(-?\d+)(.*)$/s;
const LOCALCOORD = /^\s*(\d+)\s*,\s*\d+/;

/**
 * How many whole units of the lifebar's space a pointer movement of `pixels`
 * is, on a preview `canvasWidth` pixels wide showing a lifebar `localWidth`
 * units wide. The same for both axes: the library scales both by the lifebar's
 * width (its Screen.Scale is 320 / localcoord width).
 */
export function unitsFromPixels(
  pixels: number,
  canvasWidth: number,
  localWidth: number,
): number {
  if (!(canvasWidth > 0)) return 0;
  const exact = (Math.abs(pixels) / canvasWidth) * localWidth;
  // Away from zero at the half, the same either way: Math.round(-3.5) is -3.
  const units = Math.round(exact);
  if (units === 0) return 0;
  if (pixels < 0) return -units;
  return units;
}

/** The width of the lifebar's space, from `localcoord` of its `[Info]` section. */
export function readLocalcoordWidth(document: LifebarDocument): number {
  const info = document.sections.find(
    (section) => section.name.trim().toLowerCase() === "info",
  );
  const entry = info?.entries.find(
    (candidate) => candidate.key.trim().toLowerCase() === "localcoord",
  );
  if (entry === undefined) return DEFAULT_LOCALCOORD_WIDTH;
  const match = entry.value.match(LOCALCOORD);
  if (match === null) return DEFAULT_LOCALCOORD_WIDTH;
  const width = Number(match[1]);
  if (!(width > 0)) return DEFAULT_LOCALCOORD_WIDTH;
  return width;
}

/**
 * `value` (two whole numbers) moved by `dx`, `dy`, the rest of it (spaces,
 * what follows) as written; `null` when it is not two whole numbers, which
 * is left to the person to edit.
 */
export function shiftPosition(
  value: string,
  dx: number,
  dy: number,
): string | null {
  const match = value.match(POSITION);
  if (match === null) return null;
  const [, lead, x, between, y, rest] = match;
  return `${lead}${Number(x) + dx}${between}${Number(y) + dy}${rest}`;
}

/**
 * The index of the entry that places an element: `pN.pos` of its player's
 * half, `pos` for a section the players do not share. The first one written,
 * as the library reads a repeated key. `null` when the element writes none
 * (the position is then the engine's default, which a drag would have to
 * add a line for), and for a `[Combo]` whose one `pos` serves both teams (the second is
 * the first's mirror across the lifebar there: which sign a drag means depends on the team
 * grabbed, and the draw list does not say it). A `[Combo]` or `[Action]` written for each
 * team (`team1.pos`, `team2.pos`) is found like a player's half.
 */
export function findPositionEntry(
  document: LifebarDocument,
  sectionIndex: number,
  player: 1 | 2 | 3 | 4 | null,
): number | null {
  const section = document.sections[sectionIndex];
  if (section === undefined) return null;
  if (player === null && /combo$/i.test(section.name.trim())) return null;
  let wanted = ["pos"];
  if (player !== null) wanted = [`p${player}.pos`, `team${player}.pos`];
  const index = section.entries.findIndex((entry) =>
    wanted.includes(entry.key.trim().toLowerCase()),
  );
  if (index < 0) return null;
  return index;
}

const NUDGES: Record<string, { dx: number; dy: number }> = {
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
};

/** What an arrow key moves by: one unit, ten with Shift; `null` for any other key. */
export function nudgeOfKey(
  key: string,
  shift: boolean,
): { dx: number; dy: number } | null {
  const base = NUDGES[key];
  if (base === undefined) return null;
  let step = 1;
  if (shift) step = 10;
  return { dx: base.dx * step, dy: base.dy * step };
}
