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
import { characterWasmTestOptions } from "./wasm/character-wasm-test-options.ts";
import { resetLifebarBridgeForTests } from "./wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "./wasm/lifebar-wasm-test-options.ts";

// The app fetches the lifebar WASM assets by URL; under jsdom there is no
// server, so those two URLs are served from the downloaded files instead.
function stubLifebarWasmFetch(): void {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/character/character.wasm")) {
      const bytes = await characterWasmTestOptions.fetchWasmBytes();
      return new Response(bytes as BufferSource);
    }
    if (url.endsWith("/character/wasm_exec.js")) {
      const source = await characterWasmTestOptions.fetchWasmExecSource();
      return new Response(source);
    }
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
  const zone = root.querySelector("wuik-file-drop-zone");
  if (!zone) throw new Error("lifebar folder drop zone not found");
  Object.defineProperty(file, "webkitRelativePath", {
    value: `pack/${file.name}`,
  });
  zone.dispatchEvent(
    new CustomEvent("wuik-files-selected", {
      detail: { files: [file], paths: [`pack/${file.name}`] },
    }),
  );
}

beforeEach(() => {
  resetLifebarBridgeForTests();
  stubLifebarWasmFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// A long wait before the preview opens the lifebar again: these tests are about
// the page, not the library's composing (see src/shell/live-view.test.ts).
const NO_PREVIEW = { workspace: { previewDelayMs: 600_000 } };

function mount(): HTMLElement {
  const root = document.createElement("div");
  document.body.appendChild(root);
  renderApp(root, "0.1.0", { designTokensLoaded: () => true, ...NO_PREVIEW });
  return root;
}

function startFromTemplate(root: HTMLElement): void {
  root
    .querySelector<HTMLElement>('[data-action="new-lifebar-template"]')
    ?.click();
}

function startFromBlank(root: HTMLElement): void {
  root.querySelector<HTMLElement>('[data-action="new-lifebar-blank"]')?.click();
}

function toolbarButton(root: HTMLElement, action: string): HTMLElement {
  const button = root
    .querySelector('[slot="toolbar"]')
    ?.querySelector<HTMLElement>(`[data-action="${action}"]`);
  if (!button) throw new Error(`no ${action} button in the toolbar`);
  return button;
}

/** Selects the first element and returns its first field's first box: the first number of a position. */
function firstField(root: HTMLElement): HTMLElement {
  root.querySelector<HTMLElement>("wuik-list-row")?.click();
  const field = root.querySelector<HTMLElement>(
    ".fields-panel wuik-field-pair",
  );
  if (!field) throw new Error("no text field");
  return field;
}

function typeInto(field: HTMLElement, value: string): void {
  const second = field.getAttribute("second") ?? "";
  field.dispatchEvent(
    new CustomEvent("wuik-change", { detail: { first: value, second } }),
  );
}

function firstEntryValue(): string | undefined {
  return getLifebarDocument()?.document.sections[0].entries[0].value;
}

beforeEach(() => {
  document.title = "";
  document.body.replaceChildren();
  resetLifebarDocumentForTests();
  resetSffSpriteSheetForTests();
  resetCommandStackForTests();
});

describe("renderApp", () => {
  it("shows the launch screen with the app title and a folder drop zone before anything is loaded", () => {
    const root = mount();

    expect(root.querySelector("h1")?.textContent).toBe("Lifebar Editor");
    expect(root.querySelector("wuik-file-drop-zone")).not.toBeNull();
    expect(
      root.querySelector('[data-action="new-lifebar-blank"]'),
    ).not.toBeNull();
    expect(root.querySelector(".workspace")).toBeNull();
  });

  it("sets the document title to the app name and version", () => {
    mount();

    expect(document.title).toBe("Lifebar Editor — v0.1.0");
  });

  it("replaces previous content instead of appending on repeated renders", () => {
    const root = document.createElement("div");
    renderApp(root, "0.1.0", { designTokensLoaded: () => true, ...NO_PREVIEW });
    renderApp(root, "0.1.0", { designTokensLoaded: () => true, ...NO_PREVIEW });

    expect(root.querySelectorAll(".launch-screen")).toHaveLength(1);
  });

  it("shows a visible error message instead of a blank page when the design tokens stylesheet fails to load", () => {
    const root = document.createElement("div");

    renderApp(root, "0.1.0", { designTokensLoaded: () => false });

    expect(root.querySelector(".design-tokens-error")).not.toBeNull();
    expect(root.querySelector("wuik-app-shell")).toBeNull();
    expect(document.title).toBe("Lifebar Editor — v0.1.0");
  });

  it("opens the workspace with the file's elements once a folder's lifebar loads, and stores the document with its source bytes", async () => {
    const root = mount();

    selectLifebarFolderFile(
      root,
      fileFromText("fight.def", "[Time]\npos = 160,27\n[Combo]\npos = 5,6"),
    );

    await vi.waitFor(() => {
      expect(root.querySelector(".workspace")).not.toBeNull();
    });
    expect(
      Array.from(
        root.querySelectorAll(
          ".elements-list wuik-list-row:not(.elements-list__group-toggle)",
        ),
      ).map((row) => row.querySelector("span")?.textContent),
    ).toEqual(["Time", "Combo"]);
    const loaded = getLifebarDocument();
    expect(loaded?.fileName).toBe("fight.def");
    expect(loaded?.folder?.relativePath).toBe("pack/fight.def");
    expect(new TextDecoder().decode(loaded?.source)).toContain("pos = 160,27");
    expect(root.querySelector(".workspace__file-name")?.textContent).toBe(
      "fight.def",
    );
  });

  it("shows a parse error and opens no workspace when the lifebar module cannot be fetched", async () => {
    resetLifebarBridgeForTests();
    vi.stubGlobal(
      "fetch",
      async () => new Response(null, { status: 404, statusText: "Not Found" }),
    );
    const root = mount();

    selectLifebarFolderFile(
      root,
      fileFromText("fight.def", "[Time]\npos = 1,2"),
    );

    await vi.waitFor(() => {
      expect(root.querySelector('[role="status"]')?.textContent).toContain(
        "Could not parse",
      );
    });
    expect(root.querySelector(".workspace")).toBeNull();
    expect(getLifebarDocument()).toBeNull();
  });
});

describe("renderApp — the workspace toolbar", () => {
  it("names the file, says there are no unsaved changes, and has Undo and Redo disabled", () => {
    const root = mount();
    startFromTemplate(root);

    expect(root.querySelector(".workspace__file-name")?.textContent).toBe(
      "fight.def",
    );
    expect(root.querySelector(".workspace__file-state")?.textContent).toBe(
      "Saved",
    );
    expect(toolbarButton(root, "undo").hasAttribute("disabled")).toBe(true);
    expect(toolbarButton(root, "redo").hasAttribute("disabled")).toBe(true);
  });

  it("has Save as its one primary action", () => {
    const root = mount();
    startFromTemplate(root);

    const primary = Array.from(
      root.querySelector('[slot="toolbar"]')?.querySelectorAll("wuik-button") ??
        [],
    ).filter((button) => button.getAttribute("variant") === "primary");
    expect(primary.map((button) => button.getAttribute("data-action"))).toEqual(
      ["save-export"],
    );
  });

  it("shows Unsaved at once after an edit and Saved again after undoing it", () => {
    const root = mount();
    startFromTemplate(root);

    typeInto(firstField(root), "9");
    expect(root.querySelector(".workspace__file-state")?.textContent).toBe(
      "Unsaved",
    );
    expect(
      root.querySelector(".workspace__file-state")?.getAttribute("data-state"),
    ).toBe("unsaved");

    toolbarButton(root, "undo").click();
    expect(root.querySelector(".workspace__file-state")?.textContent).toBe(
      "Saved",
    );
  });

  it("asks before 'Open another lifebar' drops unsaved changes, and does nothing when the user keeps editing", () => {
    const root = mount();
    startFromTemplate(root);
    typeInto(firstField(root), "9");

    toolbarButton(root, "open-lifebar").click();
    const discard = root.querySelector<HTMLElement>(
      '[data-action="discard-changes"]',
    );
    expect(discard?.closest("wuik-dialog")?.hasAttribute("open")).toBe(true);
    expect(
      root.querySelector(".workspace__open-dialog")?.hasAttribute("open"),
    ).toBe(false);

    root.querySelector<HTMLElement>('[data-action="keep-editing"]')?.click();

    expect(discard?.closest("wuik-dialog")?.hasAttribute("open")).toBe(false);
    expect(firstEntryValue()).toBe("9, 240");
  });

  it("opens the dialog at once when nothing is unsaved, and a new lifebar from it replaces the document and clears the undo history", () => {
    const root = mount();
    startFromTemplate(root);
    typeInto(firstField(root), "9");
    expect(commandStack.canUndo).toBe(true);

    toolbarButton(root, "open-lifebar").click();
    root.querySelector<HTMLElement>('[data-action="discard-changes"]')?.click();
    const dialog = root.querySelector(".workspace__open-dialog");
    expect(dialog?.hasAttribute("open")).toBe(true);
    dialog
      ?.querySelector<HTMLElement>('[data-action="new-lifebar-blank"]')
      ?.click();

    expect(getLifebarDocument()?.document.sections).toEqual([]);
    expect(commandStack.canUndo).toBe(false);
    expect(toolbarButton(root, "undo").hasAttribute("disabled")).toBe(true);
    expect(dialog?.hasAttribute("open")).toBe(false);
  });
});

describe("renderApp — the pane titles", () => {
  it("writes Elements and Preview as plain headings of one line, the preview's sentence in a help hint beside its title", () => {
    const root = mount();
    startFromTemplate(root);

    const elements = root.querySelector(
      ".workspace__elements .workspace__title",
    );
    const preview = root.querySelector(".workspace__preview .workspace__title");
    expect(elements?.tagName).toBe("H2");
    expect(elements?.textContent).toBe("Elements");
    expect(preview?.tagName).toBe("H2");
    expect(preview?.textContent).toBe("Preview");
    expect(
      root.querySelector(".workspace__preview wuik-help-hint")?.textContent,
    ).toBe(
      "The lifebar as a match draws it. Click an element to select it, drag it to move it.",
    );
    expect(
      root.querySelector(".workspace__elements wuik-section-header"),
    ).toBeNull();
    expect(
      root.querySelector(".workspace__preview wuik-section-header"),
    ).toBeNull();
  });

  it("titles the fields with the selected element's name only, and shows no title while none is selected", () => {
    const root = mount();
    startFromTemplate(root);
    const row = root.querySelector<HTMLElement>(
      ".workspace__fields .workspace__title-row",
    );
    expect(
      root.querySelector(".workspace__fields wuik-section-header"),
    ).toBeNull();
    expect(row?.hidden).toBe(true);

    root.querySelector<HTMLElement>("wuik-list-row")?.click();

    expect(row?.hidden).toBe(false);
    expect(row?.querySelector("h2")?.textContent).toMatch(
      /^[^,]+(, (player|team) \d)?$/,
    );
    expect(row?.querySelector("h2")?.textContent).not.toBe("Fields");
  });
});

describe("renderApp — adding an element", () => {
  it("offers the sections the lifebar lacks, adds one to the list as an undo step, and stops offering it", () => {
    const root = mount();
    startFromBlank(root);
    const choice = root.querySelector<HTMLElement>(".workspace__add-element");
    const offered = () =>
      Array.from(choice?.querySelectorAll("option") ?? [], (o) => o.value);

    expect(offered()).toContain("Time");
    expect(offered()[0]).toBe("");

    choice?.dispatchEvent(
      new CustomEvent("wuik-change", { detail: { value: "Time" } }),
    );

    expect(
      Array.from(root.querySelectorAll(".elements-list wuik-list-row"), (row) =>
        row.textContent?.trim(),
      ),
    ).toContain("Time");
    expect(offered()).not.toContain("Time");
    expect(toolbarButton(root, "undo").hasAttribute("disabled")).toBe(false);

    toolbarButton(root, "undo").click();

    expect(offered()).toContain("Time");
  });
});

describe("renderApp — a sheet made from pictures", () => {
  it("makes the sheet of a lifebar that has none from the chosen pictures, and offers to save it", async () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const saveSheetFile = vi.fn(async () => "saved" as const);
    renderApp(root, "0.1.0", {
      designTokensLoaded: () => true,
      workspace: {
        previewDelayMs: 600_000,
        decodePicture: async (file) => ({
          width: 4,
          height: 2,
          rgba: new Uint8Array(4 * 2 * 4).fill(255),
          url: `blob:${file.name}`,
        }),
        saveSheetFile,
      },
    });
    startFromBlank(root);
    const sheetName = () =>
      root.querySelector(".workspace__sheet-name")?.textContent;
    expect(sheetName()).toBe("No sprite sheet loaded");

    root.querySelector<HTMLElement>('[data-action="pictures-sheet"]')?.click();
    const choose = root.querySelector(
      ".workspace__pictures-dialog wuik-file-button[data-action='picture-files']",
    );
    if (choose === null) throw new Error("no picture button");
    choose.dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        detail: {
          files: [new File([new Uint8Array(1)], "bar.png")],
          rejected: [],
        },
      }),
    );
    await vi.waitFor(() =>
      expect(root.querySelector(".pictures-panel__row")).not.toBeNull(),
    );
    root.querySelector<HTMLElement>('[data-action="make-sheet"]')?.click();

    await vi.waitFor(
      () => expect(sheetName()).toBe("Sprite sheet fight.sff (1 groups)"),
      { timeout: 30_000 },
    );
    root.querySelector<HTMLElement>('[data-action="save-sheet"]')?.click();
    expect(saveSheetFile).toHaveBeenCalledWith(
      "fight.sff",
      expect.any(Uint8Array),
    );
  });
});

describe("renderApp — the screenpack's size", () => {
  it("offers the size of the screenpack for a lifebar that says none of its own, and says what it assumes", () => {
    window.localStorage.removeItem("lifebar-editor-screenpack");
    const root = mount();
    startFromBlank(root);

    const choice = root.querySelector<HTMLElement>(".workspace__screenpack");
    expect(choice?.hidden).toBe(false);
    expect(choice?.getAttribute("value")).toBe("320x240");
    expect(
      root.querySelector("[data-note='screenpack']")?.textContent,
    ).toContain("assumed to be 320 × 240");
  });

  it("keeps the size chosen, says so, and remembers it", () => {
    window.localStorage.removeItem("lifebar-editor-screenpack");
    const root = mount();
    startFromBlank(root);
    const choice = root.querySelector<HTMLElement>(".workspace__screenpack");

    choice?.dispatchEvent(
      new CustomEvent("wuik-change", { detail: { value: "1280x720" } }),
    );

    expect(window.localStorage.getItem("lifebar-editor-screenpack")).toBe(
      "1280x720",
    );
    expect(choice?.getAttribute("value")).toBe("1280x720");
    expect(
      root.querySelector("[data-note='screenpack']")?.textContent,
    ).toContain("the size you chose");
    window.localStorage.removeItem("lifebar-editor-screenpack");
  });
});

describe("renderApp — editing", () => {
  it("edits a field into the document, enables Undo, and Undo puts the value back in the document and in the field", () => {
    const root = mount();
    startFromTemplate(root);
    const field = firstField(root);
    const original = firstEntryValue();

    typeInto(field, "999");

    expect(firstEntryValue()).toBe("999, 240");
    expect(toolbarButton(root, "undo").hasAttribute("disabled")).toBe(false);

    toolbarButton(root, "undo").click();

    expect(firstEntryValue()).toBe(original);
    expect(
      root
        .querySelector(".fields-panel wuik-field-pair")
        ?.getAttribute("first"),
    ).toBe("320");
    expect(toolbarButton(root, "redo").hasAttribute("disabled")).toBe(false);
  });

  it("Redo after Undo applies the edit again", () => {
    const root = mount();
    startFromTemplate(root);
    typeInto(firstField(root), "999");

    toolbarButton(root, "undo").click();
    toolbarButton(root, "redo").click();

    expect(firstEntryValue()).toBe("999, 240");
  });

  it("keeps the field that was typed in, so the focus stays where the user left it", () => {
    const root = mount();
    startFromTemplate(root);
    const field = firstField(root);

    typeInto(field, "5");

    expect(root.querySelector(".fields-panel wuik-field-pair")).toBe(field);
  });
});

describe("renderApp — keyboard shortcuts wiring (backlog item 008)", () => {
  function press(target: EventTarget, key: string): void {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  it("Ctrl+S saves the same way the Save button does", async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const root = mount();
    root
      .querySelector<HTMLElement>('[data-action="new-lifebar-blank"]')
      ?.click();

    press(window, "s");

    await vi.waitFor(() => {
      expect(clickSpy).toHaveBeenCalledOnce();
    });
    expect(hasUnsavedLifebarChanges()).toBe(false);
    clickSpy.mockRestore();
  });

  it("Ctrl+Z triggers Undo and Ctrl+Y triggers Redo", () => {
    const root = mount();
    startFromTemplate(root);
    firstField(root);
    const original = firstEntryValue();
    typeInto(firstField(root), "999");

    press(window, "z");
    expect(firstEntryValue()).toBe(original);

    press(window, "y");
    expect(firstEntryValue()).toBe("999, 240");
  });

  it("Ctrl+Z leaves the document alone while focus is inside a text field, for the field's own undo", () => {
    const root = mount();
    startFromTemplate(root);
    typeInto(firstField(root), "999");
    const plain = document.createElement("input");
    root.appendChild(plain);

    press(plain, "z");

    expect(firstEntryValue()).toBe("999, 240");
  });

  it("does nothing for a key combo bound to no action", () => {
    mount();

    expect(() => press(window, "k")).not.toThrow();
  });

  it("does not pile up keydown listeners across repeated renders", () => {
    mount();
    const root = mount();
    startFromTemplate(root);
    typeInto(firstField(root), "7");
    typeInto(firstField(root), "8");

    press(window, "z");

    expect(firstEntryValue()).toBe("7, 240");
  });

  it("shows each action's shortcut on its own button as a title hint", () => {
    const root = mount();
    startFromTemplate(root);

    expect(toolbarButton(root, "undo").title).toBe("Undo (Ctrl+Z)");
    expect(toolbarButton(root, "save-export").title).toContain("(Ctrl+S)");
  });

  it("updates a button's hint live when the shared manager rebinds its action", () => {
    const root = mount();
    startFromTemplate(root);
    appShortcutManager.rebind("undo", "Ctrl+U");

    expect(toolbarButton(root, "undo").title).toBe("Undo (Ctrl+U)");
    appShortcutManager.resetToDefault("undo");
  });
});

describe("renderApp — localization (backlog item 009)", () => {
  it("has a locale switcher on the launch screen and in the workspace toolbar", () => {
    const root = mount();
    expect(
      root.querySelector(".launch-screen wuik-locale-switcher"),
    ).not.toBeNull();

    startFromTemplate(root);

    // The kit names the switcher "Language" itself, in the language in use.
    const switcher = root.querySelector(
      '[slot="toolbar"] wuik-locale-switcher',
    );
    expect(switcher).not.toBeNull();
    expect(switcher?.hasAttribute("label")).toBe(false);
  });

  it("re-translates the workspace in place when the language changes, without a reload", async () => {
    const instance = await initAppI18n();
    const root = mount();
    startFromTemplate(root);

    await instance.changeLanguage("fr");

    expect(toolbarButton(root, "undo").textContent).toBe("Annuler");
    expect(toolbarButton(root, "save-export").textContent).toBe("Enregistrer");
    expect(root.querySelector(".workspace__file-state")?.textContent).toBe(
      "Enregistré",
    );
    await instance.changeLanguage("en");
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
