import { beforeEach, describe, expect, it } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  onLifebarDocumentChange,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import { addEntry, insertionIndex, removeEntry } from "./entry-structure.ts";

function load(): void {
  setLifebarDocument({
    fileName: "fight.def",
    source: new Uint8Array(),
    document: {
      sections: [
        {
          name: "Lifebar",
          line: 1,
          entries: [
            { key: "p1.pos", value: "10,10", line: 2 },
            { key: "p1.bg0.spr", value: "1,0", line: 3 },
            { key: "p1.bg0.scale", value: "1,1", line: 4 },
            { key: "p1.front.spr", value: "2,0", line: 5 },
            { key: "p2.pos", value: "300,10", line: 6 },
            { key: "p2.bg0.spr", value: "1,1", line: 7 },
            { key: "mystery", value: "x", line: 8 },
          ],
        },
      ],
    },
  });
}

function keys(): string[] {
  return (getLifebarDocument()?.document.sections[0].entries ?? []).map(
    (e) => e.key,
  );
}

beforeEach(() => {
  resetLifebarDocumentForTests();
  commandStack.clear();
  load();
});

describe("insertionIndex", () => {
  const entries = () =>
    getLifebarDocument()?.document.sections[0].entries ?? [];

  it("goes after the last key of the same part of the same owner", () => {
    expect(insertionIndex("Lifebar", entries(), "p1", "bg0")).toBe(3);
    expect(insertionIndex("Lifebar", entries(), "p2", "bg0")).toBe(6);
  });

  it("goes after the owner's last key when the part has none yet", () => {
    expect(insertionIndex("Lifebar", entries(), "p1", "mid")).toBe(4);
  });

  it("goes at the end of the section for an owner that has no key, and for a key both sides read", () => {
    expect(insertionIndex("Lifebar", entries(), "p3", "bg0")).toBe(7);
    expect(insertionIndex("Lifebar", entries(), null, "bg0")).toBe(7);
  });
});

describe("addEntry", () => {
  it("writes the key after the last entry, as a line to add", () => {
    addEntry(0, 7, "p1.bg0.offset", "0,0");

    expect(keys()).toEqual([
      "p1.pos",
      "p1.bg0.spr",
      "p1.bg0.scale",
      "p1.front.spr",
      "p2.pos",
      "p2.bg0.spr",
      "mystery",
      "p1.bg0.offset",
    ]);
    expect(getLifebarDocument()?.document.sections[0].entries[7]).toEqual({
      key: "p1.bg0.offset",
      value: "0,0",
      line: 0,
      after: 8,
    });
  });

  it("is one undo step, and undo and redo put the line away and back", () => {
    addEntry(0, 7, "p1.bg0.offset", "0,0");
    expect(commandStack.canUndo).toBe(true);
    expect(hasUnsavedLifebarChanges()).toBe(true);

    commandStack.undo();
    expect(keys()).toHaveLength(7);
    expect(hasUnsavedLifebarChanges()).toBe(false);
    expect(commandStack.canUndo).toBe(false);

    commandStack.redo();
    expect(keys()[7]).toBe("p1.bg0.offset");
  });

  it("tells the document's listeners at the add, the undo and the redo", () => {
    let calls = 0;
    onLifebarDocumentChange(() => {
      calls += 1;
    });

    addEntry(0, 7, "p1.bg0.offset", "0,0");
    commandStack.undo();
    commandStack.redo();

    expect(calls).toBe(3);
  });
});

describe("addEntry, among its neighbours", () => {
  it("names the line of the entry it follows", () => {
    addEntry(0, 3, "p1.bg0.offset", "0,0");

    expect(keys()[3]).toBe("p1.bg0.offset");
    expect(getLifebarDocument()?.document.sections[0].entries[3]).toEqual({
      key: "p1.bg0.offset",
      value: "0,0",
      line: 0,
      after: 4,
    });
  });

  it("names the same line again for a second line added after a first one", () => {
    addEntry(0, 3, "p1.bg0.offset", "0,0");
    addEntry(0, 4, "p1.bg0.layerno", "0");

    const added = getLifebarDocument()?.document.sections[0].entries ?? [];
    expect(added.slice(3, 5).map((e) => [e.key, e.after])).toEqual([
      ["p1.bg0.offset", 4],
      ["p1.bg0.layerno", 4],
    ]);
  });

  it("names the last line when it goes last", () => {
    addEntry(0, 7, "p1.bg0.offset", "0,0");

    const last = getLifebarDocument()?.document.sections[0].entries[7];
    expect(last?.after).toBe(8);
  });

  it("puts a line first among the section's lines with no line named, so the library writes it last", () => {
    addEntry(0, 0, "p1.first", "1");

    expect(keys().at(-1)).toBe("p1.first");
  });
});

describe("removeEntry", () => {
  it("takes the line away, and undo puts the very same entry back in its place", () => {
    const entry = getLifebarDocument()?.document.sections[0].entries[2];

    removeEntry(0, 2);
    expect(keys()).not.toContain("p1.bg0.scale");

    commandStack.undo();
    expect(getLifebarDocument()?.document.sections[0].entries[2]).toBe(entry);
    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("is redone by redo", () => {
    removeEntry(0, 2);
    commandStack.undo();
    commandStack.redo();
    expect(keys()).not.toContain("p1.bg0.scale");
  });

  it("does nothing for an entry that is not there", () => {
    removeEntry(0, 40);
    removeEntry(5, 0);
    expect(keys()).toHaveLength(7);
    expect(commandStack.canUndo).toBe(false);
  });

  it("keeps an earlier edit's undo right after an add and a remove are undone", () => {
    addEntry(0, 7, "p1.bg0.offset", "0,0");
    removeEntry(0, 0);

    commandStack.undo();
    commandStack.undo();

    expect(keys()).toEqual([
      "p1.pos",
      "p1.bg0.spr",
      "p1.bg0.scale",
      "p1.front.spr",
      "p2.pos",
      "p2.bg0.spr",
      "mystery",
    ]);
  });
});
