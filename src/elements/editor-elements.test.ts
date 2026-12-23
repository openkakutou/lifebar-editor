import { describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import { listEditorElements } from "./editor-elements.ts";

describe("listEditorElements", () => {
  it("lists each section, or each player's half of a shared one, with the index of its section", () => {
    const document: LifebarDocument = {
      sections: [
        {
          name: "Time",
          line: 1,
          entries: [{ key: "pos", value: "1,2", line: 2 }],
        },
        {
          name: "Lifebar",
          line: 4,
          entries: [
            { key: "p1.bg0.spr", value: "1,0", line: 5 },
            { key: "p2.bg0.spr", value: "1,0", line: 6 },
          ],
        },
        { name: "Combo", line: 8, entries: [] },
      ],
    };

    const listed = listEditorElements(document).map((item) => [
      item.sectionIndex,
      item.element.name,
      item.element.player,
    ]);

    expect(listed).toEqual([
      [0, "Time", null],
      [1, "Lifebar", 1],
      [1, "Lifebar", 2],
      [2, "Combo", null],
    ]);
  });

  it("keeps the sections a wizard made, whose lines are all 0, apart", () => {
    const document: LifebarDocument = {
      sections: [
        { name: "Life Bar 0", line: 0, entries: [] },
        { name: "Power Bar 0", line: 0, entries: [] },
      ],
    };

    expect(
      listEditorElements(document).map((item) => item.sectionIndex),
    ).toEqual([0, 1]);
  });

  it("lists no element for a document with no section", () => {
    expect(listEditorElements({ sections: [] })).toEqual([]);
  });
});
