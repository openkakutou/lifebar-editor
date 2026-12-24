import { beforeEach, describe, expect, it } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  onLifebarDocumentChange,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import { addEntry, removeEntry } from "./entry-structure.ts";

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

describe("addEntry", () => {
  it("writes the key after the last entry, as a line to add", () => {
    addEntry(0, "p1.bg0.offset", "0,0");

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
    });
  });

  it("is one undo step, and undo and redo put the line away and back", () => {
    addEntry(0, "p1.bg0.offset", "0,0");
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

    addEntry(0, "p1.bg0.offset", "0,0");
    commandStack.undo();
    commandStack.redo();

    expect(calls).toBe(3);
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
    addEntry(0, "p1.bg0.offset", "0,0");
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
