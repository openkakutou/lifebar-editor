import { beforeEach, describe, expect, it } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  onLifebarDocumentChange,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import { beginElementMove, nudgeElement } from "./element-move.ts";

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
            { key: "p1.pos", value: "142,12", line: 2 },
            { key: "p1.range.x", value: "0,-124", line: 3 },
            { key: "p2.pos", value: "177, 12", line: 4 },
            { key: "p2.mid.facing", value: "-1", line: 5 },
          ],
        },
        {
          name: "Time",
          line: 6,
          entries: [{ key: "counter.offset", value: "0,0", line: 7 }],
        },
      ],
    },
  });
}

function values(): string[] {
  const doc = getLifebarDocument();
  if (doc === null) throw new Error("no document");
  return doc.document.sections.flatMap((s) => s.entries.map((e) => e.value));
}

beforeEach(() => {
  resetLifebarDocumentForTests();
  commandStack.clear();
  load();
});

describe("beginElementMove", () => {
  it("shows each move in the document at once, without an undo step yet", () => {
    const session = beginElementMove(0, 1);
    session?.move(5, -2);

    expect(values()[0]).toBe("147,10");
    expect(commandStack.canUndo).toBe(false);
    session?.move(7, 0);
    expect(values()[0]).toBe("149,12");
  });

  it("moves the right on screen to the right in the file for both players' sides, the mirrored one too", () => {
    beginElementMove(0, 1)?.move(5, 0);
    beginElementMove(0, 2)?.move(5, 0);

    // p2 is drawn mirrored (facing -1), and its pos is still the lifebar's absolute coordinate.
    expect(values()[0]).toBe("147,12");
    expect(values()[2]).toBe("182, 12");
  });

  it("makes the whole drag one undo step that puts the first value back, and a redo that puts the last", () => {
    const session = beginElementMove(0, 1);
    session?.move(1, 0);
    session?.move(4, 0);
    session?.move(9, 3);
    session?.commit();

    expect(values()[0]).toBe("151,15");
    commandStack.undo();
    expect(values()[0]).toBe("142,12");
    expect(commandStack.canUndo).toBe(false);
    commandStack.redo();
    expect(values()[0]).toBe("151,15");
  });

  it("changes no other value of the document", () => {
    const session = beginElementMove(0, 1);
    session?.move(3, 3);
    session?.commit();

    expect(values()).toEqual(["145,15", "0,-124", "177, 12", "-1", "0,0"]);
  });

  it("puts the value back and records nothing when cancelled", () => {
    const session = beginElementMove(0, 1);
    session?.move(30, 30);
    session?.cancel();

    expect(values()[0]).toBe("142,12");
    expect(commandStack.canUndo).toBe(false);
    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("tells nobody when a drag is cancelled before it moved anything", () => {
    let calls = 0;
    onLifebarDocumentChange(() => {
      calls += 1;
    });

    beginElementMove(0, 1)?.cancel();

    expect(calls).toBe(0);
  });

  it("records nothing for a drag that came back to where it started", () => {
    const session = beginElementMove(0, 1);
    session?.move(30, 30);
    session?.move(0, 0);
    session?.commit();

    expect(values()[0]).toBe("142,12");
    expect(commandStack.canUndo).toBe(false);
  });

  it("tells the document's listeners at each move and when the step is recorded", () => {
    let calls = 0;
    onLifebarDocumentChange(() => {
      calls += 1;
    });
    const session = beginElementMove(0, 1);

    session?.move(1, 0);
    session?.move(2, 0);
    expect(calls).toBe(2);
    session?.commit();
    expect(calls).toBe(3);
  });

  it("cannot move an element that writes no pos", () => {
    expect(beginElementMove(1, null)).toBeNull();
    expect(beginElementMove(0, 3)).toBeNull();
  });

  it("cannot move an element whose pos is not two whole numbers", () => {
    const entry = getLifebarDocument()?.document.sections[0].entries[0];
    if (entry === undefined) throw new Error("no entry");
    entry.value = "142.5,12";

    expect(beginElementMove(0, 1)).toBeNull();
  });
});

describe("nudgeElement", () => {
  it("moves by the step as one undo step", () => {
    expect(nudgeElement(0, 1, { dx: -10, dy: 0 })).toBe(true);

    expect(values()[0]).toBe("132,12");
    commandStack.undo();
    expect(values()[0]).toBe("142,12");
  });

  it("says when the element cannot be moved, and changes nothing", () => {
    expect(nudgeElement(1, null, { dx: 1, dy: 0 })).toBe(false);
    expect(commandStack.canUndo).toBe(false);
  });
});
