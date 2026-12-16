import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  commandStack,
  resetCommandStackForTests,
} from "./document/command-stack-store.ts";
import {
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  resetLifebarDocumentForTests,
} from "./document/lifebar-document-store.ts";
import { resetSffSpriteSheetForTests } from "./document/sff-sprite-sheet-store.ts";
import { initAppI18n } from "./i18n/i18n.ts";
import { designTokensLoaded, renderApp } from "./main.ts";
import { appShortcutManager } from "./shortcuts/app-shortcut-manager.ts";
import { resetLifebarBridgeForTests } from "./wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "./wasm/lifebar-wasm-test-options.ts";

// The app fetches the lifebar WASM assets by URL; under jsdom there is no
// server, so those two URLs are served from the downloaded files instead.
function stubLifebarWasmFetch(): void {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/lifebar.wasm")) {
      const bytes = await lifebarWasmTestOptions.fetchWasmBytes?.();
      return new Response(bytes as BufferSource);
    }
    if (url.endsWith("/wasm_exec.js")) {
      const source = await lifebarWasmTestOptions.fetchWasmExecSource?.();
      return new Response(source);
    }
    return new Response(null, { status: 404, statusText: "Not Found" });
  });
}

function fileFromText(name: string, text: string): File {
  return new File([text], name, { type: "text/plain" });
}

/**
 * Selects a single lifebar file via the folder input's own
 * `<input webkitdirectory>` picker (backlog item 011) -- its dropzone reads
 * `dataTransfer.items`/`webkitGetAsEntry()`, not `dataTransfer.files`, so a
 * plain files-based drop dispatch doesn't apply here; the picker path
 * exercises the same auto-load behavior more directly.
 */
function selectLifebarFolderFile(root: HTMLElement, file: File): void {
  const picker = root.querySelector<HTMLInputElement>("#lifebar-folder-picker");
  if (!picker) throw new Error("lifebar folder picker not found");
  Object.defineProperty(picker, "files", { value: [file], configurable: true });
  picker.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
  resetLifebarBridgeForTests();
  stubLifebarWasmFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("renderApp", () => {
  beforeEach(() => {
    document.title = "";
    resetLifebarDocumentForTests();
    resetSffSpriteSheetForTests();
    resetCommandStackForTests();
  });

  it("mounts a wuik-app-shell root frame with a toolbar heading and version when design tokens are loaded", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    const shell = root.querySelector("wuik-app-shell");
    expect(shell).not.toBeNull();

    const toolbar = shell?.querySelector('[slot="toolbar"]');
    expect(toolbar?.tagName.toLowerCase()).toBe("wuik-toolbar");
    expect(toolbar?.getAttribute("role")).toBe("banner");

    expect(shell?.querySelector("main")).not.toBeNull();
  });

  it("gives the app title exactly one heading, separate from the version text", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    const toolbar = root.querySelector('[slot="toolbar"]');
    const headings = toolbar?.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings?.[0].textContent).toBe("Lifebar Editor");

    const version = toolbar?.querySelector(".app-version");
    expect(version).not.toBeNull();
    expect(version?.tagName.toLowerCase()).not.toBe("h1");
    expect(version?.textContent).toBe("v0.1.0");
  });

  it("does not slot anything into the sidebar region", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    expect(root.querySelector('[slot="sidebar"]')).toBeNull();
  });

  it("sets the document title to the app name and version", () => {
    const root = document.createElement("div");

    renderApp(root, "0.2.3", { designTokensLoaded: () => true });

    expect(document.title).toBe("Lifebar Editor — v0.2.3");
  });

  it("replaces previous content instead of appending on repeated renders", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    renderApp(root, "0.2.0", { designTokensLoaded: () => true });

    expect(root.querySelectorAll("wuik-app-shell")).toHaveLength(1);
    expect(
      root.querySelector('[slot="toolbar"] .app-version')?.textContent,
    ).toBe("v0.2.0");
  });

  it("renders without throwing and keeps a valid structure when given an empty version string", () => {
    const root = document.createElement("div");

    expect(() =>
      renderApp(root, "", { designTokensLoaded: () => true }),
    ).not.toThrow();
    expect(
      root.querySelector('[slot="toolbar"] .app-version')?.textContent,
    ).toBe("v");
  });

  it("shows a visible error message instead of a blank page when the design tokens stylesheet fails to load", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => false });

    expect(root.querySelector("wuik-app-shell")).toBeNull();
    const error = root.querySelector(".design-tokens-error");
    expect(error).not.toBeNull();
    expect(error?.textContent).toMatch(/failed to load/i);
  });

  it("still sets a document title when the design tokens stylesheet fails to load", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => false });

    expect(document.title).toBe("Lifebar Editor — v0.1.0");
  });

  it("mounts the lifebar file input into the shell's main content", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    expect(
      root.querySelector(".lifebar-folder-input__dropzone"),
    ).not.toBeNull();
  });

  it("stores the loaded lifebar document in memory once a file parses successfully", async () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    selectLifebarFolderFile(
      root,
      fileFromText("fight.def", "[Info]\nname = Default\n"),
    );

    await vi.waitFor(() => {
      expect(getLifebarDocument()).not.toBeNull();
    });

    expect(getLifebarDocument()?.fileName).toBe("fight.def");
    expect(getLifebarDocument()?.document.sections).toHaveLength(1);
    expect(new TextDecoder().decode(getLifebarDocument()?.source)).toBe(
      "[Info]\nname = Default\n",
    );
  });

  it("shows a parse error and stores nothing when the lifebar module cannot be fetched", async () => {
    vi.stubGlobal(
      "fetch",
      async () => new Response(null, { status: 404, statusText: "Not Found" }),
    );
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    selectLifebarFolderFile(
      root,
      fileFromText("fight.def", "[Info]\nname = Default\n"),
    );

    await vi.waitFor(() => {
      expect(root.textContent).toContain("failed to fetch");
    });
    expect(getLifebarDocument()).toBeNull();
  });

  it("renders the elements editor for the loaded lifebar document's sections", async () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    selectLifebarFolderFile(
      root,
      fileFromText("fight.def", "[Info]\nname = Default\n"),
    );

    await vi.waitFor(() => {
      expect(
        root.querySelector(".elements-editor__section-toggle"),
      ).not.toBeNull();
    });

    expect(
      root.querySelectorAll(".elements-editor__section-toggle"),
    ).toHaveLength(1);
  });

  it("renders no elements editor before any lifebar file has loaded", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    expect(root.querySelector(".elements-editor")).toBeNull();
  });

  it("mounts the save/export action into the shell's main content", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    expect(root.querySelector('[data-action="save-export"]')).not.toBeNull();
  });

  it("mounts Undo/Redo controls into the toolbar, both disabled before anything is loaded", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    const toolbar = root.querySelector('[slot="toolbar"]');
    const undo = toolbar?.querySelector('[data-action="undo"]');
    const redo = toolbar?.querySelector('[data-action="redo"]');
    expect(undo).not.toBeNull();
    expect(redo).not.toBeNull();
    expect(undo?.hasAttribute("disabled")).toBe(true);
    expect(redo?.hasAttribute("disabled")).toBe(true);
  });
});

describe("renderApp — undo/redo wiring", () => {
  beforeEach(() => {
    resetLifebarDocumentForTests();
    resetSffSpriteSheetForTests();
    resetCommandStackForTests();
  });

  function loadTemplate(root: HTMLElement): void {
    root
      .querySelector<HTMLElement>('[data-action="new-lifebar-template"]')
      ?.click();
  }

  function firstEntryInput(root: HTMLElement): HTMLInputElement {
    root
      .querySelector<HTMLElement>(".elements-editor__section-toggle")
      ?.click();
    const input = root.querySelector<HTMLInputElement>(
      ".elements-editor__entry-input",
    );
    if (!input) throw new Error("entry input not found");
    return input;
  }

  it("editing a field enables Undo; clicking it reverts the value and the document", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    loadTemplate(root);

    const input = firstEntryInput(root);
    const originalValue = input.value;
    input.value = "999, 999";
    input.dispatchEvent(new Event("blur"));

    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "999, 999",
    );
    const toolbar = root.querySelector('[slot="toolbar"]');
    const undoButton = toolbar?.querySelector<HTMLElement>(
      '[data-action="undo"]',
    );
    expect(undoButton?.hasAttribute("disabled")).toBe(false);

    undoButton?.click();

    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      originalValue,
    );
    expect(undoButton?.hasAttribute("disabled")).toBe(true);
    const redoButton = toolbar?.querySelector<HTMLElement>(
      '[data-action="redo"]',
    );
    expect(redoButton?.hasAttribute("disabled")).toBe(false);
  });

  it("clicking Redo after Undo re-applies the edit", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    loadTemplate(root);

    const input = firstEntryInput(root);
    input.value = "999, 999";
    input.dispatchEvent(new Event("blur"));

    const toolbar = root.querySelector('[slot="toolbar"]');
    toolbar?.querySelector<HTMLElement>('[data-action="undo"]')?.click();
    toolbar?.querySelector<HTMLElement>('[data-action="redo"]')?.click();

    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "999, 999",
    );
  });

  it("starting a new lifebar clears the previous document's undo history", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    loadTemplate(root);

    const input = firstEntryInput(root);
    input.value = "999, 999";
    input.dispatchEvent(new Event("blur"));
    expect(commandStack.canUndo).toBe(true);

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    blankLifebarButton(root).click();
    confirmSpy.mockRestore();

    expect(commandStack.canUndo).toBe(false);
    const toolbar = root.querySelector('[slot="toolbar"]');
    expect(
      toolbar?.querySelector('[data-action="undo"]')?.hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("renderApp — keyboard shortcuts wiring (backlog item 008)", () => {
  beforeEach(() => {
    resetLifebarDocumentForTests();
    resetSffSpriteSheetForTests();
    resetCommandStackForTests();
  });

  function dispatchShortcut(
    target: EventTarget,
    init: { key: string; ctrlKey?: boolean },
  ): void {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: init.key,
        ctrlKey: init.ctrlKey ?? false,
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  function loadTemplateAndOpenFirstEntry(root: HTMLElement): HTMLInputElement {
    root
      .querySelector<HTMLElement>('[data-action="new-lifebar-template"]')
      ?.click();
    root
      .querySelector<HTMLElement>(".elements-editor__section-toggle")
      ?.click();
    const input = root.querySelector<HTMLInputElement>(
      ".elements-editor__entry-input",
    );
    if (!input) throw new Error("entry input not found");
    return input;
  }

  it("Ctrl+S triggers the same save/export flow as clicking the button", async () => {
    // A blank lifebar (no sections) has nothing for export-validation to
    // warn about, so save/export downloads immediately -- the template's
    // own unset sprite references would otherwise surface the "export
    // anyway" warning gate (item 005), which this test isn't exercising.
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    root
      .querySelector<HTMLElement>('[data-action="new-lifebar-blank"]')
      ?.click();

    dispatchShortcut(window, { key: "s", ctrlKey: true });

    await vi.waitFor(() => {
      expect(clickSpy).toHaveBeenCalledOnce();
    });
    expect(hasUnsavedLifebarChanges()).toBe(false);
    clickSpy.mockRestore();
  });

  it("Ctrl+Z triggers Undo and Ctrl+Y triggers Redo on the shared toolbar controls", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    const input = loadTemplateAndOpenFirstEntry(root);
    const originalValue = input.value;
    input.value = "999, 999";
    input.dispatchEvent(new Event("blur"));
    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "999, 999",
    );

    dispatchShortcut(window, { key: "z", ctrlKey: true });
    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      originalValue,
    );

    dispatchShortcut(window, { key: "y", ctrlKey: true });
    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "999, 999",
    );
  });

  it("Ctrl+Z does not run the document Undo while focus is inside a text field, leaving native field-undo alone", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    const input = loadTemplateAndOpenFirstEntry(root);
    input.value = "999, 999";
    input.dispatchEvent(new Event("blur"));
    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "999, 999",
    );

    dispatchShortcut(input, { key: "z", ctrlKey: true });

    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "999, 999",
    );
    root.remove();
  });

  it("does nothing for a key combo bound to no action", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    expect(() =>
      dispatchShortcut(window, { key: "k", ctrlKey: true }),
    ).not.toThrow();
  });

  it("does not accumulate keydown listeners across repeated renders", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    const input = loadTemplateAndOpenFirstEntry(root);
    input.value = "AAA";
    input.dispatchEvent(new Event("blur"));
    input.value = "BBB";
    input.dispatchEvent(new Event("blur"));

    dispatchShortcut(window, { key: "z", ctrlKey: true });

    // A single Ctrl+Z should undo only the most recent edit. If a stale
    // listener from the first render were still attached, this one keydown
    // would fire the handler twice and undo both edits in one press.
    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "AAA",
    );
  });
});

describe("renderApp — shortcuts panel and discoverability (backlog item 008)", () => {
  beforeEach(() => {
    resetLifebarDocumentForTests();
    resetSffSpriteSheetForTests();
    resetCommandStackForTests();
    // `appShortcutManager` is a real, long-lived singleton (persisted to the
    // real localStorage) -- reset any rebind a previous test may have left
    // behind so tests here don't leak into each other.
    for (const id of ["save-export", "undo", "redo"]) {
      appShortcutManager.resetToDefault(id);
    }
  });

  it("mounts the shared shortcuts panel, fed this app's own manager", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    const panelEl = root.querySelector("wuik-shortcuts-panel");
    expect(panelEl).not.toBeNull();
    // biome-ignore lint/suspicious/noExplicitAny: reading a custom element's own JS property, not part of any typed DOM interface.
    expect((panelEl as any).manager).toBe(appShortcutManager);
  });

  it("shows each action's current shortcut on its own button as a title/aria-keyshortcuts hint", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    const saveExportButton = root.querySelector<HTMLElement>(
      '[data-action="save-export"]',
    );
    const toolbar = root.querySelector('[slot="toolbar"]');
    const undoButton = toolbar?.querySelector<HTMLElement>(
      '[data-action="undo"]',
    );
    expect(saveExportButton?.title).toBe("Save / Export (Ctrl+S)");
    expect(saveExportButton?.getAttribute("aria-keyshortcuts")).toBe("Ctrl+S");
    expect(undoButton?.title).toBe("Undo (Ctrl+Z)");
  });

  it("updates a button's shortcut hint live when the shared manager rebinds its action", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    appShortcutManager.rebind("save-export", "Ctrl+E");

    const saveExportButton = root.querySelector<HTMLElement>(
      '[data-action="save-export"]',
    );
    expect(saveExportButton?.title).toBe("Save / Export (Ctrl+E)");
  });

  it("unsubscribes the previous render's button bindings from the shared manager before adding new ones", () => {
    const addSpy = vi.spyOn(appShortcutManager, "addEventListener");
    const removeSpy = vi.spyOn(appShortcutManager, "removeEventListener");
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    const addedByFirstRender = addSpy.mock.calls.length;
    const removedBeforeSecondRender = removeSpy.mock.calls.length;
    expect(addedByFirstRender).toBeGreaterThan(0);

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    // The second render's cleanup pass must remove exactly what the first
    // render itself added, before adding its own -- an actual leak would
    // leave this delta short of `addedByFirstRender`.
    const removedBySecondRenderCleanup =
      removeSpy.mock.calls.length - removedBeforeSecondRender;
    expect(removedBySecondRenderCleanup).toBe(addedByFirstRender);

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});

describe("designTokensLoaded", () => {
  it("returns true when the probe token resolves to a real value on the given element", () => {
    const el = document.createElement("div");
    el.style.setProperty("--wuik-color-bg", "#ffffff");

    expect(designTokensLoaded(el)).toBe(true);
  });

  it("returns false when the probe token was never declared on the given element", () => {
    const el = document.createElement("div");

    expect(designTokensLoaded(el)).toBe(false);
  });

  it("returns false when the probe token is set but whitespace-only", () => {
    const el = document.createElement("div");
    el.style.setProperty("--wuik-color-bg", "   ");

    expect(designTokensLoaded(el)).toBe(false);
  });
});

function blankLifebarButton(root: HTMLElement): HTMLElement {
  const button = root.querySelector<HTMLElement>(
    '[data-action="new-lifebar-blank"]',
  );
  if (!button) throw new Error("blank lifebar button not found");
  return button;
}

describe("renderApp — New Lifebar Wizard integration", () => {
  beforeEach(() => {
    resetLifebarDocumentForTests();
    resetSffSpriteSheetForTests();
  });

  it("renders the New Lifebar Wizard alongside the file input from the start", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    expect(blankLifebarButton(root)).not.toBeNull();
    expect(root.querySelector('input[type="file"]')).not.toBeNull();
  });

  it("creating a blank lifebar stores it and mounts the elements editor's empty state, with no file ever loaded", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    blankLifebarButton(root).click();

    expect(getLifebarDocument()?.document.sections).toEqual([]);
    expect(getLifebarDocument()?.fileName).toBe("fight.def");
  });

  it("moves focus into the first section toggle after creating from a template", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    root
      .querySelector<HTMLElement>('[data-action="new-lifebar-template"]')
      ?.click();

    expect(
      document.activeElement?.className.includes(
        "elements-editor__section-toggle",
      ),
    ).toBe(true);
    root.remove();
  });

  it("prompts before discarding an edited lifebar, and does nothing when declined", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true });
    root
      .querySelector<HTMLElement>('[data-action="new-lifebar-template"]')
      ?.click();
    const doc = getLifebarDocument();
    if (!doc) throw new Error("expected a document after creation");
    doc.document.sections[0].entries[0].value = "edited";
    expect(hasUnsavedLifebarChanges()).toBe(true);

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    blankLifebarButton(root).click();

    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(getLifebarDocument()?.document.sections[0].entries[0].value).toBe(
      "edited",
    );
    confirmSpy.mockRestore();
  });
});

describe("renderApp — localization (backlog item 009)", () => {
  beforeEach(() => {
    resetLifebarDocumentForTests();
    resetSffSpriteSheetForTests();
    resetCommandStackForTests();
    for (const id of ["save-export", "undo", "redo"]) {
      appShortcutManager.resetToDefault(id);
    }
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("renders a locale switcher in the toolbar, labelled for accessibility", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => true });

    const switcher = root.querySelector("wuik-locale-switcher");
    expect(switcher).not.toBeNull();
    expect(switcher?.getAttribute("label")).toBe("Language");
    expect(root.querySelector('[slot="toolbar"]')?.contains(switcher)).toBe(
      true,
    );
  });

  describe("live locale switching", () => {
    it("re-translates the toolbar controls and their shortcut hints when the locale changes, without a page reload", async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("en");
      const root = document.createElement("div");
      renderApp(root, "0.1.0", { designTokensLoaded: () => true });

      const toolbar = root.querySelector('[slot="toolbar"]');
      const undoButton = toolbar?.querySelector<HTMLElement>(
        '[data-action="undo"]',
      );
      const redoButton = toolbar?.querySelector<HTMLElement>(
        '[data-action="redo"]',
      );
      const saveExportButton = root.querySelector<HTMLElement>(
        '[data-action="save-export"]',
      );
      expect(undoButton?.textContent).toBe("Undo");
      expect(saveExportButton?.textContent).toBe("Save / Export");
      expect(saveExportButton?.title).toBe("Save / Export (Ctrl+S)");

      await instance.changeLanguage("fr");

      await vi.waitFor(() => {
        expect(
          root.querySelector("wuik-locale-switcher")?.getAttribute("label"),
        ).toBe("Langue");
      });
      expect(undoButton?.textContent).toBe("Annuler");
      expect(redoButton?.textContent).toBe("Rétablir");
      // Save/Export's own button text is retranslated by save-export.ts's
      // own internal onLocaleChange subscription -- see save-export.test.ts.
      // Its shortcut-hint title is main.ts's own responsibility (it's the
      // only place holding both the translated base label and the live
      // shortcut manager binding), asserted here.
      expect(saveExportButton?.title).toBe("Enregistrer / Exporter (Ctrl+S)");

      await instance.changeLanguage("en");
    });

    it("keeps an expanded elements-editor section expanded across a locale change", async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("en");
      const root = document.createElement("div");
      renderApp(root, "0.1.0", { designTokensLoaded: () => true });

      selectLifebarFolderFile(
        root,
        fileFromText("fight.def", "[Info]\nname = Default\n"),
      );

      await vi.waitFor(() => {
        expect(
          root.querySelector(".elements-editor__section-toggle"),
        ).not.toBeNull();
      });
      const toggle = root.querySelector<HTMLElement>(
        ".elements-editor__section-toggle",
      );
      toggle?.click();
      expect(toggle?.getAttribute("aria-expanded")).toBe("true");

      await instance.changeLanguage("fr");
      await vi.waitFor(() => {
        expect(
          root.querySelector("wuik-locale-switcher")?.getAttribute("label"),
        ).toBe("Langue");
      });

      const toggleAfter = root.querySelector<HTMLElement>(
        ".elements-editor__section-toggle",
      );
      expect(toggleAfter?.getAttribute("aria-expanded")).toBe("true");

      await instance.changeLanguage("en");
    });

    it("does not add a duplicate shortcut-manager listener per locale change", async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("en");
      const addSpy = vi.spyOn(appShortcutManager, "addEventListener");
      const root = document.createElement("div");
      renderApp(root, "0.1.0", { designTokensLoaded: () => true });
      const addedByRender = addSpy.mock.calls.length;

      await instance.changeLanguage("fr");
      await vi.waitFor(() => {
        expect(
          root.querySelector("wuik-locale-switcher")?.getAttribute("label"),
        ).toBe("Langue");
      });

      expect(addSpy.mock.calls.length).toBe(addedByRender);

      addSpy.mockRestore();
      await instance.changeLanguage("en");
    });
  });
});
