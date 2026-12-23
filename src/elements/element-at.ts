// Which element a click in the preview means: the one whose sprites the list
// draws under the point. The list says where each sprite lands, not which
// element asked for it, so an element is found by the sprites it names, as the
// outline is (see `drawnBoundsOfSprites`); a sprite two elements share gives
// the later of them.
import {
  type DrawList,
  type Rect,
  drawnBoundsOfSprites,
} from "../preview/draw-list.ts";
import type { TeamMode } from "../preview/match-state.ts";
import {
  type LifebarElement,
  elementShownInMode,
  spriteKeysOf,
} from "./lifebar-elements.ts";

function holds(bounds: Rect, x: number, y: number): boolean {
  return (
    x >= bounds.x &&
    x < bounds.x + bounds.w &&
    y >= bounds.y &&
    y < bounds.y + bounds.h
  );
}

function holdsPoint(
  list: DrawList,
  element: LifebarElement | undefined,
  mode: TeamMode,
  x: number,
  y: number,
): boolean {
  if (element === undefined) return false;
  if (element.sprites.length === 0) return false;
  if (!elementShownInMode(element, mode)) return false;
  const bounds = drawnBoundsOfSprites(
    list,
    spriteKeysOf(element),
    sideOf(element),
  );
  return bounds !== null && holds(bounds, x, y);
}

/** The side of the 320 x 240 view an element of a player sits on. */
export function sideOf(element: LifebarElement): 0 | 1 | null {
  if (element.player === null) return null;
  if (element.player % 2 === 1) return 0;
  return 1;
}

/**
 * The index in `elements` of the element drawn at (`x`, `y`) of the 320 x 240
 * view, the smallest box when several hold it, `null` when none does. The
 * `preferred` element wins when its own box holds the point: what is dragged
 * is the element the person selected, where sprites several elements share
 * make the picture ambiguous.
 */
export function elementAt(
  list: DrawList,
  elements: readonly LifebarElement[],
  mode: TeamMode,
  x: number,
  y: number,
  preferred: number | null = null,
): number | null {
  if (preferred !== null && holdsPoint(list, elements[preferred], mode, x, y)) {
    return preferred;
  }
  let found: number | null = null;
  let foundArea = Number.POSITIVE_INFINITY;
  elements.forEach((element, index) => {
    if (element.sprites.length === 0) return;
    if (!elementShownInMode(element, mode)) return;
    const bounds = drawnBoundsOfSprites(
      list,
      spriteKeysOf(element),
      sideOf(element),
    );
    if (bounds === null || !holds(bounds, x, y)) return;
    const area = bounds.w * bounds.h;
    if (area > foundArea) return;
    found = index;
    foundArea = area;
  });
  return found;
}
