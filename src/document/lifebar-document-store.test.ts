import { beforeEach, describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  markLifebarDocumentSaved,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "./lifebar-document-store.ts";

function emptyDocument(): LifebarDocument {
  return { sections: [] };
}

beforeEach(() => {
  resetLifebarDocumentForTests();
});

describe("getLifebarDocument", () => {
  it("is null before any file has been loaded", () => {
    expect(getLifebarDocument()).toBeNull();
  });
});

describe("setLifebarDocument / getLifebarDocument", () => {
  it("returns the exact document and file name just set", () => {
    const document = emptyDocument();
    const source = new Uint8Array([91, 73, 93]);

    setLifebarDocument({ fileName: "fight.def", document, source });

    expect(getLifebarDocument()).toEqual({
      fileName: "fight.def",
      document,
      source,
    });
  });

  it("replaces a previously loaded document rather than merging into it", () => {
    setLifebarDocument({
      fileName: "first.def",
      document: emptyDocument(),
      source: new Uint8Array(),
    });
    setLifebarDocument({
      fileName: "second.def",
      document: emptyDocument(),
      source: new Uint8Array(),
    });

    expect(getLifebarDocument()?.fileName).toBe("second.def");
  });

  it("clears the document when set back to null", () => {
    setLifebarDocument({
      fileName: "fight.def",
      document: emptyDocument(),
      source: new Uint8Array(),
    });

    setLifebarDocument(null);

    expect(getLifebarDocument()).toBeNull();
  });
});

describe("hasUnsavedLifebarChanges", () => {
  const source = new Uint8Array([91, 73, 93]);

  it("is false when nothing is loaded", () => {
    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("is false right after loading a document", () => {
    setLifebarDocument({
      fileName: "fight.def",
      document: emptyDocument(),
      source: new Uint8Array(),
    });

    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("is true once the loaded document's own object is mutated in place", () => {
    const document = emptyDocument();
    setLifebarDocument({ fileName: "fight.def", document, source });

    document.sections.push({ name: "Life Bar 0", entries: [], line: 1 });

    expect(hasUnsavedLifebarChanges()).toBe(true);
  });

  it("is false again once an edit is reverted back to its original value", () => {
    const document: LifebarDocument = {
      sections: [
        {
          name: "Life Bar 0",
          entries: [{ key: "pos", value: "0, 0", line: 2 }],
          line: 1,
        },
      ],
    };
    setLifebarDocument({ fileName: "fight.def", document, source });

    document.sections[0].entries[0].value = "5, 5";
    expect(hasUnsavedLifebarChanges()).toBe(true);

    document.sections[0].entries[0].value = "0, 0";
    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("ignores the original bytes: only the document counts as an edit", () => {
    const document = emptyDocument();
    const original = new Uint8Array([91, 73, 93]);
    setLifebarDocument({ fileName: "fight.def", document, source: original });

    original[0] = 0;

    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("is false again after markLifebarDocumentSaved, without needing to reload", () => {
    const document = emptyDocument();
    const loaded = { fileName: "fight.def", document, source };
    setLifebarDocument(loaded);
    document.sections.push({ name: "Life Bar 0", entries: [], line: 1 });
    expect(hasUnsavedLifebarChanges()).toBe(true);

    markLifebarDocumentSaved(loaded);

    expect(hasUnsavedLifebarChanges()).toBe(false);
  });

  it("keeps the current document dirty when markLifebarDocumentSaved gets another document", () => {
    const written = { fileName: "old.def", document: emptyDocument(), source };
    const document = emptyDocument();
    setLifebarDocument({ fileName: "new.def", document, source });
    document.sections.push({ name: "Life Bar 0", entries: [], line: 1 });

    markLifebarDocumentSaved(written);

    expect(hasUnsavedLifebarChanges()).toBe(true);
  });

  it("is false once nothing is loaded, even after markLifebarDocumentSaved is called with a stale reference", () => {
    const stale = {
      fileName: "fight.def",
      document: emptyDocument(),
      source: new Uint8Array(),
    };
    setLifebarDocument(stale);
    setLifebarDocument(null);

    markLifebarDocumentSaved(stale);

    expect(hasUnsavedLifebarChanges()).toBe(false);
  });
});
