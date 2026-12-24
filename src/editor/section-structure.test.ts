import { beforeEach, describe, expect, it } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  addSection,
  addableSections,
  sectionTemplates,
} from "./section-structure.ts";

function load(sections: string[]): void {
  setLifebarDocument({
    fileName: "fight.def",
    source: new Uint8Array(),
    document: {
      sections: sections.map((name, i) => ({
        name,
        line: i + 1,
        entries: [],
      })),
    },
  });
}

function names(): string[] {
  return (getLifebarDocument()?.document.sections ?? []).map((s) => s.name);
}

beforeEach(() => {
  resetLifebarDocumentForTests();
  commandStack.clear();
});

describe("addableSections", () => {
  it("lists the sections Ikemen GO reads that the file lacks, whatever the case of the ones it has", () => {
    const document: LifebarDocument = {
      sections: [
        { name: "info", line: 1, entries: [] },
        { name: "Lifebar", line: 2, entries: [] },
      ],
    };

    const missing = addableSections(document).map((t) => t.name);

    expect(missing).not.toContain("Info");
    expect(missing).not.toContain("Lifebar");
    expect(missing).toEqual(
      expect.arrayContaining([
        "Files",
        "Powerbar",
        "Face",
        "Name",
        "Time",
        "Combo",
        "Round",
        "WinIcon",
      ]),
    );
  });

  it("lists nothing once the file has them all", () => {
    const all = sectionTemplates().map((t) => ({
      name: t.name,
      line: 1,
      entries: [],
    }));

    expect(addableSections({ sections: all })).toEqual([]);
  });
});

describe("addSection", () => {
  it("adds the section with its keys as new lines, after the others, as one undo step", () => {
    load(["Info"]);

    addSection("Time");

    expect(names()).toEqual(["Info", "Time"]);
    const added = getLifebarDocument()?.document.sections[1];
    expect(added?.line).toBe(0);
    expect(added?.entries.map((e) => [e.key, e.line])).toEqual([
      ["pos", 0],
      ["framespercount", 0],
    ]);
    expect(hasUnsavedLifebarChanges()).toBe(true);

    commandStack.undo();
    expect(names()).toEqual(["Info"]);
    expect(hasUnsavedLifebarChanges()).toBe(false);
    commandStack.redo();
    expect(names()).toEqual(["Info", "Time"]);
  });

  it("adds nothing for a section it has no template for, and nothing twice", () => {
    load(["Time"]);

    addSection("Nothing");
    addSection("Time");

    expect(names()).toEqual(["Time"]);
    expect(commandStack.canUndo).toBe(false);
  });
});
