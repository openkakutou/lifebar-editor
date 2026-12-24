import { describe, expect, it } from "vitest";
import type { DrawList } from "../preview/draw-list.ts";
import {
  boundsOfElement,
  outlineOfElement,
  ownerOfElement,
} from "./element-bounds.ts";
import type { LifebarElement } from "./lifebar-elements.ts";

function element(
  name: string,
  player: LifebarElement["player"] = null,
  mode: LifebarElement["mode"] = null,
  sprites: [number, number][] = [],
): LifebarElement {
  return {
    name,
    line: 1,
    player,
    team: false,
    mode,
    sprites: sprites.map(([group, image], i) => ({
      key: `s${i}`,
      line: 1,
      group,
      image,
    })),
  };
}

describe("ownerOfElement", () => {
  it("names the section the library owns the ops by, and the side of the player or team", () => {
    expect(ownerOfElement(element("Lifebar", 1))).toEqual({
      section: "lifebar",
      side: 0,
    });
    expect(ownerOfElement(element("Powerbar", 2))).toEqual({
      section: "powerbar",
      side: 1,
    });
    expect(ownerOfElement(element("WinIcon", 2))).toEqual({
      section: "winicon",
      side: 1,
    });
    expect(ownerOfElement(element("Combo", 1))).toEqual({
      section: "combo",
      side: 0,
    });
  });

  it("takes the section of a team mode's section without its prefix, whatever the team size", () => {
    expect(ownerOfElement(element("Simul_3P Face", 3, "simul"))).toEqual({
      section: "face",
      side: 0,
    });
    expect(ownerOfElement(element("Turns Name", 2, "turns"))).toEqual({
      section: "name",
      side: 1,
    });
  });

  it("is for both sides when the section is not split by player, and for the ones both share", () => {
    expect(ownerOfElement(element("Time"))).toEqual({
      section: "time",
      side: null,
    });
    expect(ownerOfElement(element("Round", 1))).toEqual({
      section: "round",
      side: null,
    });
    expect(ownerOfElement(element("Combo"))).toEqual({
      section: "combo",
      side: null,
    });
  });

  it("is nothing for a section the library draws no element for", () => {
    expect(ownerOfElement(element("Info"))).toBeNull();
    expect(ownerOfElement(element("Begin Action 40"))).toBeNull();
    expect(ownerOfElement(element("FightFx"))).toBeNull();
  });
});

describe("boundsOfElement", () => {
  const list: DrawList = {
    ops: [
      [0, 1, 0, 10, 10, 20, 5, 0],
      [0, 1, 0, 40, 10, 20, 5, 0],
      [2, 3, 0, 65, 30, 100, 6, 9],
    ],
    texts: [],
    owners: [
      { section: "lifebar", side: 0, from: 0, to: 2 },
      { section: "combo", side: 0, from: 2, to: 3 },
    ],
  };

  it("is where the owner's ops are, for an element that names no sprite", () => {
    const combo = element("Combo", 1);
    expect(boundsOfElement(list, combo, [combo], "single")).toEqual({
      x: 30,
      y: 100,
      w: 6,
      h: 9,
    });
  });

  it("is nothing for an element that is not drawn in the team mode shown", () => {
    const tag = element("Tag Lifebar", 1, "tag");
    expect(boundsOfElement(list, tag, [tag], "single")).toBeNull();
  });

  it("tells apart the members of a team by the sprites they name, when the owner is shared", () => {
    const first = element("Simul Lifebar", 1, "simul", [[1, 0]]);
    const third = element("Simul Lifebar", 3, "simul", [[7, 0]]);
    const shared: DrawList = {
      ops: [
        [0, 1, 0, 10, 10, 20, 5, 0],
        [0, 7, 0, 10, 20, 20, 5, 0],
      ],
      texts: [],
      owners: [{ section: "lifebar", side: 0, from: 0, to: 2 }],
    };

    expect(boundsOfElement(shared, first, [first, third], "simul")).toEqual({
      x: 10,
      y: 10,
      w: 20,
      h: 5,
    });
    expect(boundsOfElement(shared, third, [first, third], "simul")).toEqual({
      x: 10,
      y: 20,
      w: 20,
      h: 5,
    });
  });

  it("falls back to the sprites it names for a list that says no owners", () => {
    const old: DrawList = { ops: [[0, 1, 0, 10, 10, 20, 5, 0]], texts: [] };
    const lifebar = element("Lifebar", 1, null, [[1, 0]]);
    expect(boundsOfElement(old, lifebar, [lifebar], "single")).toEqual({
      x: 10,
      y: 10,
      w: 20,
      h: 5,
    });
    const combo = element("Combo", 1);
    expect(boundsOfElement(old, combo, [combo], "single")).toBeNull();
  });
});

describe("outlineOfElement", () => {
  it("gives the owner of a section the library draws, whether or not it names a sprite", () => {
    const combo = element("Combo", 1);
    expect(outlineOfElement(combo, [combo], "single")).toEqual({
      sprites: new Set(),
      side: 0,
      owner: { section: "combo", side: 0, narrow: false },
    });
  });

  it("narrows by the sprites when another element shown has the same owner", () => {
    const first = element("Simul Lifebar", 1, "simul", [[1, 0]]);
    const third = element("Simul Lifebar", 3, "simul", [[7, 0]]);
    expect(
      outlineOfElement(first, [first, third], "simul")?.owner?.narrow,
    ).toBe(true);
    expect(outlineOfElement(first, [first], "simul")?.owner?.narrow).toBe(
      false,
    );
  });

  it("is nothing for a section nothing is drawn for that names no sprite, and for one not shown in the mode", () => {
    const info = element("Info");
    expect(outlineOfElement(info, [info], "single")).toBeNull();
    const tag = element("Tag Lifebar", 1, "tag", [[1, 0]]);
    expect(outlineOfElement(tag, [tag], "single")).toBeNull();
  });

  it("still outlines by the sprites a section names that the library has no owner for", () => {
    const extra = element("Begin Action 400", null, null, [[400, 0]]);
    expect(outlineOfElement(extra, [extra], "single")).toEqual({
      sprites: new Set(["400,0"]),
      side: null,
    });
  });
});
