import { describe, expect, it } from "vitest";
import type { DrawList } from "../preview/draw-list.ts";
import { elementAt } from "./element-at.ts";
import type { LifebarElement } from "./lifebar-elements.ts";

function element(
  name: string,
  sprites: [number, number][],
  extra: Partial<LifebarElement> = {},
): LifebarElement {
  return {
    name,
    line: 1,
    player: null,
    team: false,
    mode: null,
    sprites: sprites.map(([group, image], i) => ({
      key: `spr${i}`,
      line: 1,
      group,
      image,
    })),
    ...extra,
  };
}

// A sprite op: [0, group, image, x, y, w, h].
const list: DrawList = {
  texts: [],
  ops: [
    [0, 1, 0, 0, 0, 100, 20], // wide bar
    [0, 2, 0, 10, 5, 10, 10], // small icon over the bar
    [0, 3, 0, 200, 0, 100, 20], // other side
  ],
};

describe("elementAt", () => {
  it("returns the element whose drawn sprite holds the point", () => {
    const elements = [element("Bar", [[1, 0]]), element("Other", [[3, 0]])];
    expect(elementAt(list, elements, "single", 250, 10)).toBe(1);
  });

  it("prefers the smallest box when several hold the point, the icon over the bar behind it", () => {
    const elements = [element("Bar", [[1, 0]]), element("Icon", [[2, 0]])];
    expect(elementAt(list, elements, "single", 15, 10)).toBe(1);
  });

  it("returns null when no element is drawn at the point", () => {
    const elements = [element("Bar", [[1, 0]])];
    expect(elementAt(list, elements, "single", 150, 200)).toBeNull();
  });

  it("skips an element that is not drawn in the team mode shown", () => {
    const elements = [
      element("Bar", [[1, 0]], { mode: "tag" }),
      element("Plain", [[1, 0]]),
    ];
    expect(elementAt(list, elements, "single", 50, 10)).toBe(1);
  });

  it("keeps a player's element to the half of the view that player is on", () => {
    const elements = [
      element("P2 bar", [[3, 0]], { player: 2 }),
      element("P1 bar", [[3, 0]], { player: 1 }),
    ];
    expect(elementAt(list, elements, "single", 250, 10)).toBe(0);
  });

  it("takes the later element of two that tie, since it is drawn over the earlier one", () => {
    const elements = [element("A", [[1, 0]]), element("B", [[1, 0]])];
    expect(elementAt(list, elements, "single", 50, 10)).toBe(1);
  });

  it("keeps the preferred element when its box holds the point, even where another one is drawn over it", () => {
    const elements = [element("A", [[1, 0]]), element("B", [[1, 0]])];
    expect(elementAt(list, elements, "single", 50, 10, 0)).toBe(0);
  });

  it("falls back to what is drawn there when the preferred element's box does not hold the point", () => {
    const elements = [element("Bar", [[1, 0]]), element("Other", [[3, 0]])];
    expect(elementAt(list, elements, "single", 250, 10, 0)).toBe(1);
  });

  it("ignores a preferred element that is not drawn in the team mode shown", () => {
    const elements = [
      element("Tag bar", [[1, 0]], { mode: "tag" }),
      element("Plain", [[1, 0]]),
    ];
    expect(elementAt(list, elements, "single", 50, 10, 0)).toBe(1);
  });
});
