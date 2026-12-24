import { describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  detectFaceScale,
  detectFeatures,
  elementShownInMode,
  listElements,
  ownerOfKey,
  spriteKeysOf,
  withMessageSprites,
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
      action: false,
    });
    expect(
      detectFeatures(
        doc(
          { name: "Lifebar", entries: [["p1.red.anim", "10"]] },
          { name: "Guardbar", entries: [] },
          { name: "Simul Stunbar", entries: [] },
        ),
      ),
    ).toEqual({ guard: true, stun: true, redLife: true, action: false });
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

describe("detectFeatures, the [Action] section", () => {
  it("says the lifebar has messages when it has an [Action] section, whatever its case", () => {
    expect(detectFeatures(doc({ name: "Action", entries: [] })).action).toBe(
      true,
    );
    expect(detectFeatures(doc({ name: " action ", entries: [] })).action).toBe(
      true,
    );
  });

  it("does not take a [Begin Action] block, nor a mode's section, for it", () => {
    expect(
      detectFeatures(doc({ name: "Begin Action 400", entries: [] })).action,
    ).toBe(false);
  });
});

describe("the sections written for a team", () => {
  const action = () =>
    doc({
      name: "Action",
      entries: [
        ["team1.pos", "10,95"],
        ["team1.bg.spr", "400,0"],
        ["team2.pos", "309,95"],
        ["team2.bg.spr", "400,1"],
        ["displaytime", "90"],
      ],
    });

  it("splits [Action] and [Combo] by the team their keys name, as a player's half", () => {
    const elements = listElements(action());

    expect(elements.map((e) => [e.name, e.player, e.team])).toEqual([
      ["Action", 1, true],
      ["Action", 2, true],
    ]);
    expect(spriteKeysOf(elements[0])).toEqual(new Set(["400,0"]));
    expect(spriteKeysOf(elements[1])).toEqual(new Set(["400,1"]));
  });

  it("does not call a player's section a team's", () => {
    const [first] = listElements(
      doc({ name: "Lifebar", entries: [["p1.pos", "1,1"]] }),
    );
    expect(first.team).toBe(false);
  });

  it("reads which player or team a key is for", () => {
    expect(ownerOfKey("p3.front.spr")).toBe(3);
    expect(ownerOfKey("P2.pos")).toBe(2);
    expect(ownerOfKey("team2.bg.offset")).toBe(2);
    expect(ownerOfKey("Team1.pos")).toBe(1);
    expect(ownerOfKey("pos")).toBeNull();
    expect(ownerOfKey("team3.pos")).toBeNull();
    expect(ownerOfKey("teams.pos")).toBeNull();
  });
});

describe("withMessageSprites", () => {
  const element = (name: string, player: 1 | 2 | null) => ({
    name,
    line: 1,
    player,
    team: player !== null,
    mode: null,
    sprites: [],
  });

  it("adds, to a team's [Action] half, the sprites of the messages its side shows", () => {
    const messages: [
      { id: "danger"; startTick: number }[],
      { id: "dizzy"; startTick: number }[],
    ] = [[{ id: "danger", startTick: 5 }], [{ id: "dizzy", startTick: 9 }]];

    expect(
      spriteKeysOf(withMessageSprites(element("Action", 1), messages)),
    ).toEqual(new Set(["405,0"]));
    expect(
      spriteKeysOf(withMessageSprites(element("Action", 2), messages)),
    ).toEqual(new Set(["406,0"]));
  });

  it("leaves every other element as it is", () => {
    const messages: [{ id: "danger"; startTick: number }[], never[]] = [
      [{ id: "danger", startTick: 5 }],
      [],
    ];
    const lifebar = element("Lifebar", 1);

    expect(withMessageSprites(lifebar, messages)).toBe(lifebar);
    const plainAction = element("Action", null);
    expect(withMessageSprites(plainAction, messages)).toBe(plainAction);
  });
});
