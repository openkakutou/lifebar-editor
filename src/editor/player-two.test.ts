import { beforeEach, describe, expect, it } from "vitest";
import {
  commandStack,
  resetCommandStackForTests,
} from "../document/command-stack-store.ts";
import {
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import type { LifebarEntry } from "../lifebar/document.ts";
import { copyToPlayerTwo, entriesForPlayerTwo } from "./player-two.ts";

const entry = (key: string, value: string, line = 1): LifebarEntry => ({
  key,
  value,
  line,
});

describe("entriesForPlayerTwo", () => {
  it("mirrors the position across the lifebar's width and the horizontal range and offset, and faces the drawing the other way", () => {
    const made = entriesForPlayerTwo(
      [
        entry("p1.pos", "12, 10"),
        entry("p1.range.x", "0, 100"),
        entry("p1.front.spr", "1, 0"),
        entry("p1.front.offset", "4, 2"),
        entry("p1.front.scale", "2, 2"),
      ],
      320,
    );
    expect(made).toEqual([
      { key: "p2.pos", value: "308, 10" },
      { key: "p2.range.x", value: "0, -100" },
      { key: "p2.front.spr", value: "1, 0" },
      { key: "p2.front.facing", value: "-1" },
      { key: "p2.front.offset", value: "-4, 2" },
      { key: "p2.front.scale", value: "2, 2" },
    ]);
  });

  it("keeps what player 2 has, turns an explicit facing round, and mirrors the alignment of a text", () => {
    const made = entriesForPlayerTwo(
      [
        entry("p1.pos", "40, 8"),
        entry("p1.name.font", "1, 0, 1"),
        entry("p1.bg.spr", "2, 0"),
        entry("p1.bg.facing", "-1"),
        entry("p2.pos", "270, 8"),
      ],
      320,
    );
    expect(made).toEqual([
      { key: "p2.name.font", value: "1, 0, -1" },
      { key: "p2.bg.spr", value: "2, 0" },
      { key: "p2.bg.facing", value: "1" },
    ]);
  });

  it("uses the lifebar's width for the mirror", () => {
    expect(entriesForPlayerTwo([entry("p1.pos", "10, 5")], 640)).toEqual([
      { key: "p2.pos", value: "630, 5" },
    ]);
  });

  it("makes nothing for a section that has no player 1 key lacking its twin", () => {
    expect(
      entriesForPlayerTwo(
        [entry("p1.pos", "1, 1"), entry("p2.pos", "2, 2"), entry("time", "3")],
        320,
      ),
    ).toEqual([]);
  });
});

describe("copyToPlayerTwo", () => {
  beforeEach(() => {
    resetLifebarDocumentForTests();
    resetCommandStackForTests();
  });

  it("adds every key in one undo step that takes them all out again", () => {
    const section = {
      name: "Lifebar",
      line: 1,
      entries: [entry("p1.pos", "12, 10", 2), entry("p1.front.spr", "1, 0", 3)],
    };
    setLifebarDocument({
      fileName: "fight.def",
      source: new Uint8Array(),
      document: {
        sections: [
          { name: "Info", line: 0, entries: [entry("localcoord", "320, 240")] },
          section,
        ],
      },
    });

    copyToPlayerTwo(1);

    expect(section.entries.map((e) => e.key)).toEqual([
      "p1.pos",
      "p1.front.spr",
      "p2.pos",
      "p2.front.spr",
      "p2.front.facing",
    ]);
    expect(section.entries[2]).toMatchObject({ line: 0, after: 3 });

    commandStack.undo();

    expect(section.entries.map((e) => e.key)).toEqual([
      "p1.pos",
      "p1.front.spr",
    ]);
  });
});
