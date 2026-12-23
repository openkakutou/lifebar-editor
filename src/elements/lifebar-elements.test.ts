import { describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  detectFaceScale,
  detectFeatures,
  elementShownInMode,
  listElements,
  spriteKeysOf,
} from "./lifebar-elements.ts";

function doc(
  ...sections: { name: string; entries: [string, string][] }[]
): LifebarDocument {
  return {
    sections: sections.map((section, index) => ({
      name: section.name,
      line: index * 10 + 1,
      entries: section.entries.map(([key, value], i) => ({
        key,
        value,
        line: index * 10 + 2 + i,
      })),
    })),
  };
}

describe("listElements", () => {
  it("splits a section shared by the players into one element for each player, the shared keys going to both", () => {
    const elements = listElements(
      doc({
        name: "Lifebar",
        entries: [
          ["p1.pos", "8,8"],
          ["p1.front.spr", "2,0"],
          ["p2.front.spr", "2,1"],
          ["bg.spr", "9,9"],
        ],
      }),
    );
    expect(elements.map((e) => e.name)).toEqual(["Lifebar", "Lifebar"]);
    expect(elements.map((e) => e.player)).toEqual([1, 2]);
    expect(elements[0].line).toBe(1);
    expect(spriteKeysOf(elements[0])).toEqual(new Set(["2,0", "9,9"]));
    expect(spriteKeysOf(elements[1])).toEqual(new Set(["2,1", "9,9"]));
  });

  it("keeps a section with no player prefix as one element", () => {
    const elements = listElements(
      doc({
        name: "Time",
        entries: [
          ["bg.spr", "5,0"],
          ["pos", "160,20"],
        ],
      }),
    );
    expect(elements).toHaveLength(1);
    expect(elements[0].player).toBeNull();
  });

  it("reads the classic numbered sprite keys and ignores a value that is not a group and image", () => {
    const elements = listElements(
      doc({
        name: "P1 Life Bar",
        entries: [
          ["0.spr", "0,0"],
          ["1.spr", "garbage"],
          ["pos", "1,1"],
        ],
      }),
    );
    expect(spriteKeysOf(elements[0])).toEqual(new Set(["0,0"]));
  });

  it("makes elements for the third and fourth player of a simul lifebar, naming the mode", () => {
    const elements = listElements(
      doc({
        name: "Simul_3P Lifebar",
        entries: [
          ["p1.bg0.spr", "1,0"],
          ["p3.bg0.spr", "1,1"],
        ],
      }),
    );
    expect(elements.map((e) => e.player)).toEqual([1, 3]);
    expect(elements.map((e) => e.mode)).toEqual(["simul", "simul"]);
  });
});

describe("elementShownInMode", () => {
  it("shows a mode's own sections in that mode, and the plain ones whatever the mode", () => {
    const [plain] = listElements(doc({ name: "Time", entries: [] }));
    const [turns] = listElements(doc({ name: "Turns Lifebar", entries: [] }));
    expect(elementShownInMode(plain, "tag")).toBe(true);
    expect(elementShownInMode(turns, "turns")).toBe(true);
    expect(elementShownInMode(turns, "single")).toBe(false);
  });
});

describe("detectFeatures", () => {
  it("finds guard, stun and red life only where the file has them", () => {
    expect(detectFeatures(doc({ name: "Lifebar", entries: [] }))).toEqual({
      guard: false,
      stun: false,
      redLife: false,
    });
    expect(
      detectFeatures(
        doc(
          { name: "Lifebar", entries: [["p1.red.anim", "10"]] },
          { name: "Guardbar", entries: [] },
          { name: "Simul Stunbar", entries: [] },
        ),
      ),
    ).toEqual({ guard: true, stun: true, redLife: true });
  });
});

describe("detectFaceScale", () => {
  it("is the first number of the player one face scale of the Face section", () => {
    expect(
      detectFaceScale(
        doc({ name: "Face", entries: [["p1.face.scale", " 0.56, 0.56"]] }),
      ),
    ).toBe(0.56);
    expect(
      detectFaceScale(
        doc({ name: "Face", entries: [["p1.face.scale", ".25,.25"]] }),
      ),
    ).toBe(0.25);
  });

  it("is 1 when the lifebar says none or something that is not a number", () => {
    expect(detectFaceScale(doc({ name: "Face", entries: [] }))).toBe(1);
    expect(
      detectFaceScale(
        doc({ name: "Face", entries: [["p1.face.scale", "big"]] }),
      ),
    ).toBe(1);
    expect(detectFaceScale(doc({ name: "Time", entries: [] }))).toBe(1);
  });
});
