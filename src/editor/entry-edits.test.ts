import { beforeEach, describe, expect, it } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  onLifebarDocumentChange,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import { commitEntryEdit } from "./entry-edits.ts";

function load(): void {
  setLifebarDocument({
    fileName: "fight.def",
    source: new Uint8Array(),
    document: {
      sections: [
        {
          name: "Time",
          line: 1,
          entries: [{ key: "pos", value: "160,27", line: 2 }],
        },
      ],
    },
  });
}

function posValue(): string | undefined {
  return getLifebarDocument()?.document.sections[0].entries[0].value;
}

beforeEach(() => {
  resetLifebarDocumentForTests();
  commandStack.clear();
  load();
});

describe("commitEntryEdit", () => {
  it("makes the edit an undo step that puts the old value back, and a redo step that puts the new one again", () => {
    // The field has already written its value into the document, as it does.
    const entry = getLifebarDocument()?.document.sections[0].entries[0];
    if (entry === undefined) throw new Error("no entry");
    entry.value = "167,27";

    commitEntryEdit(0, 0, "160,27", "167,27");
    expect(commandStack.canUndo).toBe(true);
    expect(hasUnsavedLifebarChanges()).toBe(true);

    commandStack.undo();
    expect(posValue()).toBe("160,27");
    expect(hasUnsavedLifebarChanges()).toBe(false);

    commandStack.redo();
    expect(posValue()).toBe("167,27");
    expect(hasUnsavedLifebarChanges()).toBe(true);
  });

  it("tells the document listeners at the edit, at the undo and at the redo", () => {
    let calls = 0;
    onLifebarDocumentChange(() => {
      calls += 1;
    });
    const entry = getLifebarDocument()?.document.sections[0].entries[0];
    if (entry === undefined) throw new Error("no entry");
    entry.value = "1,2";

    commitEntryEdit(0, 0, "160,27", "1,2");
    expect(calls).toBe(1);
    commandStack.undo();
    expect(calls).toBe(2);
    commandStack.redo();
    expect(calls).toBe(3);
  });
});
