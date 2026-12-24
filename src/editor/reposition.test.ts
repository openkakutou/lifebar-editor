import { describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  findPositionEntry,
  nudgeOfKey,
  readLocalcoordWidth,
  shiftPosition,
  unitsFromPixels,
} from "./reposition.ts";

function doc(sections: [string, [string, string][]][]): LifebarDocument {
  return {
    sections: sections.map(([name, entries]) => ({
      name,
      line: 1,
      entries: entries.map(([key, value]) => ({ key, value, line: 1 })),
    })),
  };
}

describe("unitsFromPixels", () => {
  it("counts a 320-unit lifebar at the preview's own width", () => {
    // 640 px wide canvas, 320 units: two pixels per unit.
    expect(unitsFromPixels(20, 640, 320)).toBe(10);
  });

  it("counts a 1280-unit lifebar in four times as many units for the same movement", () => {
    expect(unitsFromPixels(20, 640, 1280)).toBe(40);
  });

  it("gives the same units at any preview size for the same share of the width", () => {
    expect(unitsFromPixels(25, 400, 640)).toBe(unitsFromPixels(50, 800, 640));
  });

  it("rounds to a whole unit, to the nearest, in both directions", () => {
    expect(unitsFromPixels(7, 640, 320)).toBe(4);
    expect(unitsFromPixels(-7, 640, 320)).toBe(-4);
    expect(unitsFromPixels(2.9, 640, 320)).toBe(1);
  });

  it("gives zero, never negative zero, for a movement under half a unit", () => {
    expect(Object.is(unitsFromPixels(-0.4, 640, 320), 0)).toBe(true);
  });

  it("moves nothing on a canvas of no width", () => {
    expect(unitsFromPixels(30, 0, 320)).toBe(0);
  });
});

describe("readLocalcoordWidth", () => {
  it("reads the width of the [Info] localcoord", () => {
    const d = doc([["Info", [["localcoord", "1280, 720"]]]]);
    expect(readLocalcoordWidth(d)).toBe(1280);
  });

  it("is 320 when the lifebar says none or says nonsense", () => {
    expect(readLocalcoordWidth(doc([["Info", []]]))).toBe(320);
    expect(readLocalcoordWidth(doc([]))).toBe(320);
    expect(readLocalcoordWidth(doc([["Info", [["localcoord", "wide"]]]]))).toBe(
      320,
    );
    expect(
      readLocalcoordWidth(doc([["Info", [["localcoord", "-640,480"]]]])),
    ).toBe(320);
  });

  it("matches the section and the key whatever their case and spaces", () => {
    const d = doc([["  info ", [[" LocalCoord ", "640,480"]]]]);
    expect(readLocalcoordWidth(d)).toBe(640);
  });
});

describe("shiftPosition", () => {
  it("adds the movement to both numbers", () => {
    expect(shiftPosition("142,12", 5, -3)).toBe("147,9");
  });

  it("keeps the spaces and what follows the second number as written", () => {
    expect(shiftPosition("  0 ,  20   ;comment", 4, 1)).toBe(
      "  4 ,  21   ;comment",
    );
  });

  it("goes below zero and past the lifebar's edge", () => {
    expect(shiftPosition("3,3", -10, 400)).toBe("-7,403");
  });

  it("leaves a value it cannot read as two whole numbers alone", () => {
    expect(shiftPosition("140", 1, 1)).toBeNull();
    expect(shiftPosition("1.5,2", 1, 1)).toBeNull();
    expect(shiftPosition("a,b", 1, 1)).toBeNull();
    expect(shiftPosition("", 1, 1)).toBeNull();
  });

  it("returns the value as it was for no movement", () => {
    expect(shiftPosition("142, 12", 0, 0)).toBe("142, 12");
  });
});

describe("findPositionEntry", () => {
  const lifebar = doc([
    [
      "Lifebar",
      [
        ["p1.pos", "142,12"],
        ["p1.range.x", "0,-124"],
        ["p2.pos", "177,12"],
        ["p2.bg0.offset", "0,0"],
      ],
    ],
    ["Round", [["pos", "160,100"]]],
    ["Time", [["counter.offset", "0,0"]]],
    ["Combo", [["pos", "10,100"]]],
  ]);

  it("finds the position of the player's own half of a section", () => {
    expect(findPositionEntry(lifebar, 0, 1)).toBe(0);
    expect(findPositionEntry(lifebar, 0, 2)).toBe(2);
  });

  it("finds the plain pos of a section that is not split by player", () => {
    expect(findPositionEntry(lifebar, 1, null)).toBe(0);
  });

  it("finds nothing in a section that writes no pos, and moves no sub-part by itself", () => {
    expect(findPositionEntry(lifebar, 2, null)).toBeNull();
  });

  it("finds nothing in [Combo], whose second team is mirrored from the same pos", () => {
    expect(findPositionEntry(lifebar, 3, null)).toBeNull();
  });

  it("finds nothing for a player whose half writes no pos, nor for a section out of range", () => {
    expect(findPositionEntry(lifebar, 0, 3)).toBeNull();
    expect(findPositionEntry(lifebar, 9, null)).toBeNull();
  });

  it("takes the first pos when a hand-edited file repeats it, as the library's reader does", () => {
    const twice = doc([
      [
        "Lifebar",
        [
          ["p1.pos", "1,1"],
          ["p1.pos", "2,2"],
        ],
      ],
    ]);
    expect(findPositionEntry(twice, 0, 1)).toBe(0);
  });

  it("reads the key whatever its case and spaces", () => {
    const loose = doc([["Lifebar", [[" P1.Pos ", "1,1"]]]]);
    expect(findPositionEntry(loose, 0, 1)).toBe(0);
  });
});

describe("nudgeOfKey", () => {
  it("moves by one unit with an arrow", () => {
    expect(nudgeOfKey("ArrowLeft", false)).toEqual({ dx: -1, dy: 0 });
    expect(nudgeOfKey("ArrowRight", false)).toEqual({ dx: 1, dy: 0 });
    expect(nudgeOfKey("ArrowUp", false)).toEqual({ dx: 0, dy: -1 });
    expect(nudgeOfKey("ArrowDown", false)).toEqual({ dx: 0, dy: 1 });
  });

  it("moves by ten with Shift", () => {
    expect(nudgeOfKey("ArrowRight", true)).toEqual({ dx: 10, dy: 0 });
    expect(nudgeOfKey("ArrowUp", true)).toEqual({ dx: 0, dy: -10 });
  });

  it("answers nothing to any other key", () => {
    expect(nudgeOfKey("a", false)).toBeNull();
    expect(nudgeOfKey("Escape", true)).toBeNull();
  });
});

describe("findPositionEntry, a team's half", () => {
  const sections = doc([
    [
      "Action",
      [
        ["team1.pos", "10,95"],
        ["team1.spacing", "0,3"],
        ["team2.pos", "309,95"],
      ],
    ],
    [
      "Combo",
      [
        ["team1.pos", "10,80"],
        ["team2.pos", "309,80"],
      ],
    ],
    ["Combo", [["pos", "10,98"]]],
  ]);

  it("finds teamN.pos for the half of that team", () => {
    expect(findPositionEntry(sections, 0, 1)).toBe(0);
    expect(findPositionEntry(sections, 0, 2)).toBe(2);
  });

  it("moves a [Combo] written for each team on its own, the mirror being written out", () => {
    expect(findPositionEntry(sections, 1, 2)).toBe(1);
  });

  it("still finds nothing in a [Combo] whose one pos serves both teams", () => {
    expect(findPositionEntry(sections, 2, null)).toBeNull();
  });
});
