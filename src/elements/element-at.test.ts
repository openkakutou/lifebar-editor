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

describe("elementAt, with the owners of the list", () => {
  const owned: DrawList = {
    texts: [],
    ops: [
      [0, 1, 0, 0, 0, 100, 20, 0], // the life bar, left
      [0, 1, 0, 0, 40, 100, 20, 0], // the power bar draws the same sprite
      [2, 3, 0, 65, 120, 100, 8, 12], // the combo's glyph, left
    ],
    owners: [
      { section: "lifebar", side: 0, from: 0, to: 1 },
      { section: "powerbar", side: 0, from: 1, to: 2 },
      { section: "combo", side: 0, from: 2, to: 3 },
    ],
  };
  const lifebar = element("Lifebar", [[1, 0]], { player: 1 });
  const powerbar = element("Powerbar", [[1, 0]], { player: 1 });
  const combo = element("Combo", [], { player: 1 });

  it("tells two elements that draw the same sprite apart by their owners", () => {
    const elements = [lifebar, powerbar, combo];
    expect(elementAt(owned, elements, "single", 50, 10)).toBe(0);
    expect(elementAt(owned, elements, "single", 50, 50)).toBe(1);
  });

  it("finds an element that names no sprite, by the glyphs it drew", () => {
    expect(
      elementAt(owned, [lifebar, powerbar, combo], "single", 122, 105),
    ).toBe(2);
  });
});
