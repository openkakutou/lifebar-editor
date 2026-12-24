// Which element a click in the preview means: the one drawn under the point,
// found by where the library says each element draws (see `element-bounds.ts`);
// the smallest box when several hold it.
import type { DrawList, Rect } from "../preview/draw-list.ts";
import type { TeamMode } from "../preview/match-state.ts";
import { boundsOfElement } from "./element-bounds.ts";
import type { LifebarElement } from "./lifebar-elements.ts";

export { sideOf } from "./lifebar-elements.ts";

function holds(bounds: Rect, x: number, y: number): boolean {
  return (
    x >= bounds.x &&
    x < bounds.x + bounds.w &&
    y >= bounds.y &&
    y < bounds.y + bounds.h
  );
}

/**
 * The index in `elements` of the element drawn at (`x`, `y`) of the 320 x 240
 * view, the smallest box when several hold it, `null` when none does. The
 * `preferred` element wins when its own box holds the point: what is dragged
 * is the element the person selected, where elements drawn in the same place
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
  if (preferred !== null) {
    const element = elements[preferred];
    if (element !== undefined) {
      const bounds = boundsOfElement(list, element, elements, mode);
      if (bounds !== null && holds(bounds, x, y)) return preferred;
    }
  }
  let found: number | null = null;
  let foundArea = Number.POSITIVE_INFINITY;
  elements.forEach((element, index) => {
    const bounds = boundsOfElement(list, element, elements, mode);
    if (bounds === null || !holds(bounds, x, y)) return;
    const area = bounds.w * bounds.h;
    if (area > foundArea) return;
    found = index;
    foundArea = area;
  });
  return found;
}
