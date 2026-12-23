import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type LifebarEditorDocument,
  hasUnsavedLifebarChanges,
  resetLifebarDocumentForTests,
  setLifebarDocument,
} from "../document/lifebar-document-store.ts";
import type { SffSpriteSheetDocument } from "../document/sff-sprite-sheet-store.ts";
import { initAppI18n } from "../i18n/i18n.ts";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  resetLifebarBridgeForTests,
  writeLifebarDefinition,
} from "../wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "../wasm/lifebar-wasm-test-options.ts";
import type { ExportProblem } from "./export-validation.ts";
import { renderFieldsPanel } from "./fields-panel.ts";
import { renderSaveExport } from "./save-export.ts";

function textBytes(text: string): Uint8Array {
  // Wrapped so the bytes are jsdom-realm: the WASM module only takes those.
  return new Uint8Array(new TextEncoder().encode(text));
}

function lifebarDocument(
  overrides: Partial<LifebarEditorDocument> = {},
): LifebarEditorDocument {
  const document: LifebarDocument = {
    sections: [
      {
        name: "Info",
        line: 1,
        entries: [{ key: "name", value: "x", line: 2 }],
      },
    ],
  };
  return {
    fileName: "fight.def",
    document,
    source: textBytes("[Info]\nname = x\n"),
    ...overrides,
  };
}

const writtenBytes = new Uint8Array([1, 2, 3]);
const writeOk = () =>
  vi.fn().mockResolvedValue({ ok: true, bytes: writtenBytes });

function click(root: HTMLElement, selector: string): void {
  root
    .querySelector<HTMLElement>(selector)
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

/** Lets the click handler's pending write settle. */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function clickAndSettle(
  root: HTMLElement,
  selector: string,
): Promise<void> {
  click(root, selector);
  await settle();
}

function statusText(root: HTMLElement): string | null | undefined {
  return root.querySelector(".save-export__status")?.textContent;
}

describe("renderSaveExport", () => {
  it("renders a save button and an empty status", () => {
    const root = document.createElement("div");

    renderSaveExport(root, { getLifebarDocument: () => lifebarDocument() });

    expect(root.querySelector('[data-action="save-export"]')).not.toBeNull();
    expect(statusText(root)).toBe("");
  });

  it("writes the document over its original bytes and downloads exactly the written bytes under the original filename, when there are no problems", async () => {
    const root = document.createElement("div");
    const doc = lifebarDocument({ fileName: "arena.def" });
    const writeLifebar = writeOk();
    const triggerDownload = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => doc,
      getSffSpriteSheet: () => null,
      writeLifebar,
      findExportProblems: () => [],
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(writeLifebar).toHaveBeenCalledWith(doc.source, doc.document);
    expect(triggerDownload).toHaveBeenCalledTimes(1);
    expect(triggerDownload).toHaveBeenCalledWith(writtenBytes, "arena.def");
    expect(statusText(root)).toMatch(/saved arena\.def/i);
  });

  it("marks the document saved (clearing the unsaved-changes flag) on a successful export", async () => {
    const root = document.createElement("div");
    const markLifebarDocumentSaved = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      getSffSpriteSheet: () => null,
      writeLifebar: writeOk(),
      findExportProblems: () => [],
      triggerDownload: vi.fn(),
      markLifebarDocumentSaved,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(markLifebarDocumentSaved).toHaveBeenCalledTimes(1);
  });

  it("does not mark the document saved when a blocking problem stops the export", async () => {
    const root = document.createElement("div");
    const markLifebarDocumentSaved = vi.fn();
    const writeLifebar = writeOk();

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      getSffSpriteSheet: () => null,
      writeLifebar,
      findExportProblems: () => [
        { sectionName: "Info", message: "broken", severity: "blocking" },
      ],
      triggerDownload: vi.fn(),
      markLifebarDocumentSaved,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(markLifebarDocumentSaved).not.toHaveBeenCalled();
    expect(writeLifebar).not.toHaveBeenCalled();
  });

  it("does nothing when clicked with no lifebar loaded", async () => {
    const root = document.createElement("div");
    const writeLifebar = writeOk();
    const triggerDownload = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => null,
      writeLifebar,
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(writeLifebar).not.toHaveBeenCalled();
    expect(triggerDownload).not.toHaveBeenCalled();
  });

  it("shows a blocking error and never downloads when a problem is blocking, with no override offered", async () => {
    const root = document.createElement("div");
    const findExportProblems = vi.fn().mockReturnValue([
      {
        sectionName: "Info",
        message: 'contains a ";"',
        severity: "blocking",
      },
    ] as ExportProblem[]);
    const triggerDownload = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      findExportProblems,
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(triggerDownload).not.toHaveBeenCalled();
    expect(statusText(root)).toContain('contains a ";"');
    expect(root.querySelector('[data-action="export-anyway"]')).toBeNull();
  });

  it("shows a warning with an 'export anyway' action when a problem is only a warning, and does not download yet", async () => {
    const root = document.createElement("div");
    const findExportProblems = vi.fn().mockReturnValue([
      {
        sectionName: "Info",
        message: "does not match any sprite",
        severity: "warning",
      },
    ] as ExportProblem[]);
    const triggerDownload = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      writeLifebar: writeOk(),
      findExportProblems,
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(triggerDownload).not.toHaveBeenCalled();
    expect(statusText(root)).toContain("does not match any sprite");
    expect(root.querySelector('[data-action="export-anyway"]')).not.toBeNull();
  });

  it("puts the status and the 'export anyway' action in the container it is given, and only the button in root", async () => {
    const root = document.createElement("div");
    const notice = document.createElement("div");

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      writeLifebar: writeOk(),
      findExportProblems: () => [
        { sectionName: "Info", message: "check it", severity: "warning" },
      ],
      triggerDownload: vi.fn(),
      statusContainer: notice,
    });
    await clickAndSettle(root, '[data-action="save-export"]');

    expect(root.querySelector(".save-export__status")).toBeNull();
    expect(root.querySelector('[data-action="export-anyway"]')).toBeNull();
    expect(notice.querySelector(".save-export__status")?.textContent).toContain(
      "check it",
    );
    expect(
      notice.querySelector('[data-action="export-anyway"]'),
    ).not.toBeNull();
  });

  it("clearStatus empties the status and withdraws the 'export anyway' action, which an edit made out of date", async () => {
    const root = document.createElement("div");
    const handle = renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      writeLifebar: writeOk(),
      findExportProblems: () => [
        { sectionName: "Info", message: "check it", severity: "warning" },
      ],
      triggerDownload: vi.fn(),
    });
    await clickAndSettle(root, '[data-action="save-export"]');
    expect(statusText(root)).toContain("check it");

    handle.clearStatus();

    expect(statusText(root)).toBe("");
    expect(root.querySelector('[data-action="export-anyway"]')).toBeNull();
  });

  it("exports despite the warning once 'export anyway' is clicked", async () => {
    const root = document.createElement("div");
    const doc = lifebarDocument({ fileName: "arena.def" });
    const triggerDownload = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => doc,
      writeLifebar: writeOk(),
      findExportProblems: () => [
        { sectionName: "Info", message: "unresolved", severity: "warning" },
      ],
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');
    await clickAndSettle(root, '[data-action="export-anyway"]');

    expect(triggerDownload).toHaveBeenCalledWith(writtenBytes, "arena.def");
    expect(statusText(root)).toMatch(/saved arena\.def/i);
    expect(root.querySelector('[data-action="export-anyway"]')).toBeNull();
  });

  it("saves nothing of the old document when 'export anyway' is clicked after another document replaced it", async () => {
    resetLifebarDocumentForTests();
    const root = document.createElement("div");
    const oldDoc = lifebarDocument({ fileName: "old.def" });
    const newDoc = lifebarDocument({ fileName: "new.def" });
    setLifebarDocument(oldDoc);
    const writeLifebar = writeOk();
    const triggerDownload = vi.fn();

    renderSaveExport(root, {
      writeLifebar,
      findExportProblems: () => [
        { sectionName: "Info", message: "unresolved", severity: "warning" },
      ],
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');
    setLifebarDocument(newDoc);
    newDoc.document.sections[0]?.entries.push({
      key: "author",
      value: "me",
      line: 0,
    });
    await clickAndSettle(root, '[data-action="export-anyway"]');

    expect(writeLifebar).not.toHaveBeenCalled();
    expect(triggerDownload).not.toHaveBeenCalled();
    expect(hasUnsavedLifebarChanges()).toBe(true);
    resetLifebarDocumentForTests();
  });

  it("marks the written document saved once 'export anyway' exports the current one", async () => {
    resetLifebarDocumentForTests();
    const root = document.createElement("div");
    const doc = lifebarDocument();
    setLifebarDocument(doc);
    doc.document.sections[0]?.entries.push({
      key: "author",
      value: "me",
      line: 0,
    });
    expect(hasUnsavedLifebarChanges()).toBe(true);

    renderSaveExport(root, {
      writeLifebar: writeOk(),
      findExportProblems: () => [
        { sectionName: "Info", message: "unresolved", severity: "warning" },
      ],
      triggerDownload: vi.fn(),
    });
    await clickAndSettle(root, '[data-action="save-export"]');
    await clickAndSettle(root, '[data-action="export-anyway"]');

    expect(hasUnsavedLifebarChanges()).toBe(false);
    resetLifebarDocumentForTests();
  });

  it("reads the sprite sheet's spriteGroups when checking problems, defaulting to null when none is loaded", async () => {
    const root = document.createElement("div");
    const sheet: SffSpriteSheetDocument = {
      fileName: "sheet.sff",
      sffBytes: new Uint8Array(),
      spriteGroups: [],
    };
    const findExportProblems = vi.fn().mockReturnValue([] as ExportProblem[]);

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      getSffSpriteSheet: () => sheet,
      findExportProblems,
      writeLifebar: writeOk(),
      triggerDownload: () => {},
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(findExportProblems).toHaveBeenCalledWith(
      lifebarDocument().document,
      sheet.spriteGroups,
    );
  });

  it("returns a handle whose triggerSaveExport() performs the same export as clicking the button (backlog item 008)", async () => {
    const root = document.createElement("div");
    const doc = lifebarDocument({ fileName: "arena.def" });
    const triggerDownload = vi.fn();

    const handle = renderSaveExport(root, {
      getLifebarDocument: () => doc,
      findExportProblems: () => [],
      writeLifebar: writeOk(),
      triggerDownload,
    });
    await handle.triggerSaveExport();

    expect(triggerDownload).toHaveBeenCalledWith(writtenBytes, "arena.def");
  });

  it("the handle's triggerSaveExport() is blocked by the same validation gate as a click", async () => {
    const root = document.createElement("div");
    const triggerDownload = vi.fn();

    const handle = renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      findExportProblems: () => [
        { sectionName: "Info", message: "broken", severity: "blocking" },
      ],
      triggerDownload,
    });
    await handle.triggerSaveExport();

    expect(triggerDownload).not.toHaveBeenCalled();
  });

  it("exposes the rendered save/export button on the handle", () => {
    const root = document.createElement("div");

    const handle = renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
    });

    expect(handle.button).toBe(
      root.querySelector('[data-action="save-export"]'),
    );
  });
});

describe("renderSaveExport — write failures", () => {
  it("shows the library's refusal as a blocking status, with no download and the document not marked saved", async () => {
    const root = document.createElement("div");
    const triggerDownload = vi.fn();
    const markLifebarDocumentSaved = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument({ fileName: "arena.def" }),
      findExportProblems: () => [],
      writeLifebar: async () => ({
        ok: false,
        error: 'section "Info" key "name": value holds a line break',
      }),
      triggerDownload,
      markLifebarDocumentSaved,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(statusText(root)).toBe(
      'Could not save arena.def: section "Info" key "name": value holds a line break',
    );
    expect(triggerDownload).not.toHaveBeenCalled();
    expect(markLifebarDocumentSaved).not.toHaveBeenCalled();
  });

  it("shows an error status when the library cannot start, with no download and the document not marked saved", async () => {
    const root = document.createElement("div");
    const triggerDownload = vi.fn();
    const markLifebarDocumentSaved = vi.fn();

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument({ fileName: "arena.def" }),
      findExportProblems: () => [],
      writeLifebar: async () => {
        throw new Error("failed to fetch ./wasm/lifebar/lifebar.wasm: 404");
      },
      triggerDownload,
      markLifebarDocumentSaved,
    });

    await clickAndSettle(root, '[data-action="save-export"]');

    expect(statusText(root)).toBe(
      "Could not save arena.def: failed to fetch ./wasm/lifebar/lifebar.wasm: 404",
    );
    expect(triggerDownload).not.toHaveBeenCalled();
    expect(markLifebarDocumentSaved).not.toHaveBeenCalled();
  });

  it("removes a pending 'export anyway' action when its export then fails", async () => {
    const root = document.createElement("div");
    const doc = lifebarDocument();

    renderSaveExport(root, {
      getLifebarDocument: () => doc,
      findExportProblems: () => [
        { sectionName: "Info", message: "unresolved", severity: "warning" },
      ],
      writeLifebar: async () => ({ ok: false, error: "refused" }),
      triggerDownload: vi.fn(),
    });

    await clickAndSettle(root, '[data-action="save-export"]');
    await clickAndSettle(root, '[data-action="export-anyway"]');

    expect(statusText(root)).toBe("Could not save fight.def: refused");
    expect(root.querySelector('[data-action="export-anyway"]')).toBeNull();
  });

  it("recovers: a later successful save replaces the error status", async () => {
    const root = document.createElement("div");
    const writeLifebar = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "refused" })
      .mockResolvedValueOnce({ ok: true, bytes: writtenBytes });

    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      findExportProblems: () => [],
      writeLifebar,
      triggerDownload: vi.fn(),
    });

    await clickAndSettle(root, '[data-action="save-export"]');
    await clickAndSettle(root, '[data-action="save-export"]');

    expect(statusText(root)).toBe("Saved fight.def.");
  });
});

describe("renderSaveExport — with the real lifebar module", () => {
  const realWrite = (source: Uint8Array, document: LifebarDocument) =>
    writeLifebarDefinition(source, document, lifebarWasmTestOptions);

  it("downloads the original bytes with only the edited value changed", async () => {
    resetLifebarBridgeForTests();
    const root = document.createElement("div");
    const doc = lifebarDocument({
      source: textBytes("; note\n[Info]\nname   = x ; c\n"),
    });
    doc.document.sections[0].line = 2;
    doc.document.sections[0].entries[0] = { key: "name", value: "y", line: 3 };
    const triggerDownload = vi.fn();

    const handle = renderSaveExport(root, {
      getLifebarDocument: () => doc,
      findExportProblems: () => [],
      writeLifebar: realWrite,
      triggerDownload,
    });

    await handle.triggerSaveExport();

    expect(triggerDownload).toHaveBeenCalledTimes(1);
    const [bytes] = triggerDownload.mock.calls[0] as [Uint8Array];
    expect(new TextDecoder().decode(bytes)).toBe(
      "; note\n[Info]\nname   = y ; c\n",
    );
  });

  it("saves a value typed in a field with a trailing space, written trimmed", async () => {
    resetLifebarBridgeForTests();
    const doc = lifebarDocument({
      source: textBytes("[Info]\nname = x\n"),
    });
    doc.document.sections[0].line = 1;
    doc.document.sections[0].entries[0] = { key: "name", value: "x", line: 2 };
    const editorRoot = document.createElement("div");
    renderFieldsPanel(editorRoot, {
      document: doc.document,
      sectionIndex: 0,
      player: null,
      spriteGroups: null,
      onEntryChange: () => {},
    });
    (editorRoot.querySelector("wuik-text-input") as HTMLElement).dispatchEvent(
      new CustomEvent("wuik-change", { detail: { value: "y " } }),
    );
    const root = document.createElement("div");
    const triggerDownload = vi.fn();

    const handle = renderSaveExport(root, {
      getLifebarDocument: () => doc,
      findExportProblems: () => [],
      writeLifebar: realWrite,
      triggerDownload,
    });
    await handle.triggerSaveExport();

    expect(triggerDownload).toHaveBeenCalledTimes(1);
    const [bytes] = triggerDownload.mock.calls[0] as [Uint8Array];
    expect(new TextDecoder().decode(bytes)).toBe("[Info]\nname = y\n");
  });

  it("refuses a value with a line break: library message shown, nothing downloaded, not marked saved", async () => {
    resetLifebarBridgeForTests();
    const root = document.createElement("div");
    const doc = lifebarDocument();
    doc.document.sections[0].entries[0].value = "x\ny = 1";
    const triggerDownload = vi.fn();
    const markLifebarDocumentSaved = vi.fn();

    const handle = renderSaveExport(root, {
      getLifebarDocument: () => doc,
      findExportProblems: () => [],
      writeLifebar: realWrite,
      triggerDownload,
      markLifebarDocumentSaved,
    });

    await handle.triggerSaveExport();

    expect(statusText(root)).toMatch(/^Could not save fight\.def: .*name/);
    expect(triggerDownload).not.toHaveBeenCalled();
    expect(markLifebarDocumentSaved).not.toHaveBeenCalled();
  });
});

describe("renderSaveExport — live locale switching (backlog item 009)", () => {
  afterEach(async () => {
    window.localStorage.clear();
  });

  it("renders the button translated into the active locale", async () => {
    const instance = await initAppI18n();
    await instance.changeLanguage("fr");

    const root = document.createElement("div");
    renderSaveExport(root, { getLifebarDocument: () => lifebarDocument() });

    expect(root.querySelector('[data-action="save-export"]')?.textContent).toBe(
      "Enregistrer",
    );

    await instance.changeLanguage("en");
  });

  it("re-translates the button and an already-shown 'saved' status in place, without re-exporting", async () => {
    const instance = await initAppI18n();
    await instance.changeLanguage("en");

    const root = document.createElement("div");
    const doc = lifebarDocument({ fileName: "arena.def" });
    const triggerDownload = vi.fn();
    renderSaveExport(root, {
      getLifebarDocument: () => doc,
      findExportProblems: () => [],
      writeLifebar: writeOk(),
      triggerDownload,
    });

    await clickAndSettle(root, '[data-action="save-export"]');
    expect(triggerDownload).toHaveBeenCalledTimes(1);

    await instance.changeLanguage("fr");

    expect(root.querySelector('[data-action="save-export"]')?.textContent).toBe(
      "Enregistrer",
    );
    expect(root.querySelector(".save-export__status")?.textContent).toBe(
      "arena.def enregistré.",
    );
    // Re-translating never re-triggers the export.
    expect(triggerDownload).toHaveBeenCalledTimes(1);

    await instance.changeLanguage("en");
  });

  it("re-translates the 'export anyway' button label in place while a warning is pending", async () => {
    const instance = await initAppI18n();
    await instance.changeLanguage("en");

    const root = document.createElement("div");
    renderSaveExport(root, {
      getLifebarDocument: () => lifebarDocument(),
      findExportProblems: () => [
        { sectionName: "Info", message: "unresolved", severity: "warning" },
      ],
      writeLifebar: writeOk(),
      triggerDownload: vi.fn(),
    });

    await clickAndSettle(root, '[data-action="save-export"]');
    expect(
      root.querySelector('[data-action="export-anyway"]')?.textContent,
    ).toBe("Export anyway");

    await instance.changeLanguage("fr");

    expect(
      root.querySelector('[data-action="export-anyway"]')?.textContent,
    ).toBe("Exporter quand même");

    await instance.changeLanguage("en");
  });
});
