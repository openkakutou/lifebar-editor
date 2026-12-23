// How the list of elements is grouped and filtered: the sections of the single
// match first, then the sections each team mode draws (Simul, Turns, Tag), then
// the `[Begin Action NNN]` blocks, which are animations the other sections point
// at rather than things a match shows. Pure, so the list only renders it.
import type { LifebarElement } from "./lifebar-elements.ts";

export type GroupId = "main" | "simul" | "turns" | "tag" | "action";

/** The order the groups are listed in: the single match first. */
export const GROUP_ORDER: readonly GroupId[] = [
  "main",
  "simul",
  "turns",
  "tag",
  "action",
];

const BEGIN_ACTION = /^begin action(\s|$)/i;

export function groupOf(element: LifebarElement): GroupId {
  if (BEGIN_ACTION.test(element.name)) return "action";
  if (element.mode !== null) return element.mode;
  return "main";
}

/** Whether the element's name holds the filter (a part of it, any case); a blank filter keeps every element. */
export function matchesFilter(
  element: LifebarElement,
  filter: string,
): boolean {
  const wanted = filter.trim().toLowerCase();
  if (wanted === "") return true;
  return element.name.toLowerCase().includes(wanted);
}
