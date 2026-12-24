import { beforeEach, describe, expect, it } from "vitest";
import {
  commandStack,
  resetCommandStackForTests,
} from "../document/command-stack-store.ts";
import {
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import type { LifebarDocument } from "../lifebar/document.ts";
import { addAction, frameLine } from "./animation-structure.ts";

function load(): LifebarDocument {
  const document: LifebarDocument = {
    sections: [
      { name: "Info", line: 1, entries: [] },
      { name: "Begin Action 7", line: 3, entries: [] },
    ],
  };
  setLifebarDocument({
    fileName: "fight.def",
    source: new Uint8Array(),
    document,
  });
  return document;
}

beforeEach(() => {
  resetLifebarDocumentForTests();
  resetCommandStackForTests();
});

describe("frameLine", () => {
  it("writes a frame as Ikemen GO reads it: sprite, offset, ticks", () => {
    expect(frameLine({ group: 3, image: 1, time: 4 })).toBe("3,1, 0,0, 4");
    expect(frameLine({ group: 3, image: 0, time: -1 })).toBe("3,0, 0,0, -1");
  });
});

describe("addAction", () => {
  it("adds the [Begin Action N] of those frames after the others, as one undo step", () => {
    const document = load();

    const added = addAction(9, [
      { group: 1, image: 0, time: 3 },
      { group: 2, image: 0, time: -1 },
    ]);

    expect(added).toBe(true);
    expect(document.sections.at(-1)).toEqual({
      name: "Begin Action 9",
      line: 0,
      entries: [],
      lines: ["1,0, 0,0, 3", "2,0, 0,0, -1"],
    });

    commandStack.undo();

    expect(document.sections.map((s) => s.name)).toEqual([
      "Info",
      "Begin Action 7",
    ]);
  });

  it("refuses a number the file already has, and frames of no sprite", () => {
    const document = load();

    expect(addAction(7, [{ group: 1, image: 0, time: 3 }])).toBe(false);
    expect(addAction(9, [])).toBe(false);
    expect(document.sections).toHaveLength(2);
  });
});
