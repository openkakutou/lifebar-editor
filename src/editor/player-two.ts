// "Do the same for player 2": an element made for player 1 (`p1.pos`,
// `p1.front.spr`, ...) gets the keys of player 2 its lifebar lacks, mirrored as
// every Ikemen GO lifebar does it: the position across the lifebar's width,
// the horizontal range and offset negated, a drawing facing the other way, a
// text aligned the other way. Written as one undo step.
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  notifyLifebarDocumentChanged,
} from "../document/lifebar-document-store.ts";
import type { LifebarEntry } from "../lifebar/document.ts";

export interface NewKey {
  key: string;
  value: string;
}

function numbers(value: string): number[] {
  return value.split(",").map((part) => Number(part.trim()));
}

function written(values: number[]): string {
  return values.map((n) => String(n)).join(", ");
}

/** `-0` is `0`: a negated 0 must not be written as "-0". */
function negate(n: number): number {
  return n === 0 ? 0 : -n;
}

function mirroredValue(rest: string, value: string, width: number): string {
  const parts = numbers(value);
  if (rest === "pos" && parts.length >= 1) {
    return written([width - parts[0], ...parts.slice(1)]);
  }
  if (rest === "range.x") return written(parts.map(negate));
  if (rest.endsWith(".offset") && parts.length >= 1) {
    return written([negate(parts[0]), ...parts.slice(1)]);
  }
  if (rest.endsWith(".facing")) return written(parts.map(negate));
  if (rest.endsWith(".font") && parts.length >= 3) {
    return written([parts[0], parts[1], negate(parts[2]), ...parts.slice(3)]);
  }
  return value.trim();
}

const SPRITE_PART = /^(.*)\.(spr|anim)$/;

/**
 * The player 2 keys a section lacks, in the order of the player 1 keys they
 * come from; `width` is the lifebar's `localcoord` width.
 */
export function entriesForPlayerTwo(
  entries: readonly LifebarEntry[],
  width: number,
): NewKey[] {
  const has = new Set(entries.map((entry) => entry.key.trim().toLowerCase()));
  const made: NewKey[] = [];
  for (const entry of entries) {
    const key = entry.key.trim();
    const match = key.toLowerCase().match(/^p1\.(.+)$/);
    if (match === null) continue;
    const rest = match[1];
    const twin = `p2.${rest}`;
    if (has.has(twin)) continue;
    made.push({ key: twin, value: mirroredValue(rest, entry.value, width) });
    const part = rest.match(SPRITE_PART);
    const facing = part === null ? null : `${part[1]}.facing`;
    if (
      facing !== null &&
      !has.has(`p1.${facing}`) &&
      !has.has(`p2.${facing}`)
    ) {
      made.push({ key: `p2.${facing}`, value: "-1" });
      has.add(`p2.${facing}`);
    }
  }
  return made;
}

/** The lifebar's width: the first number of `[Info] localcoord`, 320 by default. */
export function lifebarWidth(
  sections: readonly { name: string; entries: readonly LifebarEntry[] }[],
): number {
  const info = sections.find((s) => s.name.trim().toLowerCase() === "info");
  const coord = info?.entries.find(
    (e) => e.key.trim().toLowerCase() === "localcoord",
  );
  const width = coord === undefined ? Number.NaN : numbers(coord.value)[0];
  return Number.isFinite(width) && width > 0 ? width : 320;
}

/** How many keys the section lacks for player 2 (0 hides the action). */
export function missingForPlayerTwo(sectionIndex: number): number {
  const loaded = getLifebarDocument();
  const section = loaded?.document.sections[sectionIndex];
  if (loaded === null || section === undefined) return 0;
  return entriesForPlayerTwo(
    section.entries,
    lifebarWidth(loaded.document.sections),
  ).length;
}

/** Adds the keys of player 2 the section lacks, at its end, as one undo step. */
export function copyToPlayerTwo(sectionIndex: number): void {
  const loaded = getLifebarDocument();
  const section = loaded?.document.sections[sectionIndex];
  if (loaded === null || section === undefined) return;
  const keys = entriesForPlayerTwo(
    section.entries,
    lifebarWidth(loaded.document.sections),
  );
  if (keys.length === 0) return;
  const last = section.entries[section.entries.length - 1];
  const after = last === undefined ? undefined : last.line || last.after;
  const added: LifebarEntry[] = keys.map(({ key, value }) => {
    const entry: LifebarEntry = { key, value, line: 0 };
    if (after !== undefined) entry.after = after;
    return entry;
  });
  const start = section.entries.length;
  commandStack.push({
    do: () => {
      section.entries.splice(start, 0, ...added);
      notifyLifebarDocumentChanged();
    },
    undo: () => {
      section.entries.splice(start, added.length);
      notifyLifebarDocumentChanged();
    },
  });
}
