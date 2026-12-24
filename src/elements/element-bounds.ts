// Where an element is drawn in the preview. The library's list says which run
// of ops each element asked for (`owners`, lifebar library v0.16.0: the section
// and the side), so an element is found by what it drew, glyphs of a text
// included, not by the sprites its section names. A list without owners, or an
// element the library owns no ops for, falls back to those sprites.
//
// Where the owners do less: the members of a Simul or Tag team (`p1`, `p3`) are
// one owner (the slot is not in the list), so they are told apart by the sprites
// they name when they name some.
import {
  type DrawList,
  type Rect,
  drawnBoundsOfOwner,
  drawnBoundsOfSprites,
} from "../preview/draw-list.ts";
import type { TeamMode } from "../preview/match-state.ts";
import {
  type LifebarElement,
  elementShownInMode,
  sideOf,
  spriteKeysOf,
} from "./lifebar-elements.ts";

const OWNED_SECTIONS = new Set([
  "lifebar",
  "powerbar",
  "guardbar",
  "stunbar",
  "face",
  "name",
  "time",
  "winicon",
  "combo",
  "action",
  "round",
]);
/** The sections both sides share: the library marks their ops side -1. */
const SHARED_SECTIONS = new Set(["time", "round"]);
const MODE_PREFIX = /^(simul|turns|tag)(_[34]p)?\s+/i;

export interface ElementOwner {
  section: string;
  side: 0 | 1 | null;
}

/** The section and side the library owns the ops of this element by, `null` for a section it draws nothing for. */
export function ownerOfElement(element: LifebarElement): ElementOwner | null {
  const section = element.name
    .trim()
    .replace(MODE_PREFIX, "")
    .replace(/\s+/g, "")
    .toLowerCase();
  if (!OWNED_SECTIONS.has(section)) return null;
  if (SHARED_SECTIONS.has(section)) return { section, side: null };
  return { section, side: sideOf(element) };
}

function sameOwner(a: ElementOwner, b: ElementOwner): boolean {
  return a.section === b.section && a.side === b.side;
}

/**
 * Where `element` is drawn in `list` in the team `mode` shown, `null` when it
 * is not (or is not shown in that mode). `elements` are all the elements, to
 * know whether others share its owner.
 */
export function boundsOfElement(
  list: DrawList,
  element: LifebarElement,
  elements: readonly LifebarElement[],
  mode: TeamMode,
): Rect | null {
  if (!elementShownInMode(element, mode)) return null;
  const owner = ownerOfElement(element);
  if (owner !== null && list.owners !== undefined) {
    const sprites = spriteKeysOf(element);
    const siblings = elements.filter((other) => {
      if (other === element || !elementShownInMode(other, mode)) return false;
      const otherOwner = ownerOfElement(other);
      return otherOwner !== null && sameOwner(owner, otherOwner);
    });
    let narrow: ReadonlySet<string> | undefined;
    if (siblings.length > 0) narrow = sprites;
    return drawnBoundsOfOwner(list, owner, narrow);
  }
  if (element.sprites.length === 0) return null;
  return drawnBoundsOfSprites(list, spriteKeysOf(element), sideOf(element));
}

/** What the preview outlines for an element: the sprites it names, its side, and, when the library draws something for it, its owner. */
export interface ElementOutline {
  sprites: ReadonlySet<string>;
  side: 0 | 1 | null;
  owner?: { section: string; side: 0 | 1 | null; narrow: boolean };
}

/** The outline of `element` in the team `mode` shown, `null` when there is nothing to outline (a section the library draws nothing for and that names no sprite, or one that is not shown in this mode). */
export function outlineOfElement(
  element: LifebarElement,
  elements: readonly LifebarElement[],
  mode: TeamMode,
): ElementOutline | null {
  if (!elementShownInMode(element, mode)) return null;
  const owner = ownerOfElement(element);
  if (owner === null && element.sprites.length === 0) return null;
  const outline: ElementOutline = {
    sprites: spriteKeysOf(element),
    side: sideOf(element),
  };
  if (owner !== null) {
    const narrow = elements.some((other) => {
      if (other === element || !elementShownInMode(other, mode)) return false;
      const otherOwner = ownerOfElement(other);
      return otherOwner !== null && sameOwner(owner, otherOwner);
    });
    outline.owner = { ...owner, narrow };
  }
  return outline;
}
