import "@openkakutou/web-ui-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initAppI18n } from "../i18n/i18n.ts";
import { resetLifebarBridgeForTests } from "../wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "../wasm/lifebar-wasm-test-options.ts";
import { renderLifebarFolderInput } from "./lifebar-folder-input-view.ts";
import type { LifebarFolderInputOptions } from "./lifebar-folder-input.ts";

// Wrapped in `new Uint8Array(...)`: see src/wasm/lifebar-bridge.test.ts.
function defFileOptions(text: string): LifebarFolderInputOptions {
  return {
    readFileBytes: async () => new Uint8Array(new TextEncoder().encode(text)),
    bridgeOptions: lifebarWasmTestOptions,
  };
}

beforeEach(() => {
  resetLifebarBridgeForTests();
});

function makeFile(name: string, contents = "x"): File {
  return new File([contents], name);
}

function withRelativePath(file: File, relativePath: string): File {
  Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
  return file;
}

function dropZone(root: HTMLElement): HTMLElement {
  return root.querySelector("wuik-file-drop-zone") as HTMLElement;
}

function status(root: HTMLElement): HTMLElement {
  return root.querySelector('[role="status"]') as HTMLElement;
}

/** Reports a folder to the app the way the kit's drop zone does, whether it was picked or dropped. */
async function selectViaPicker(
  root: HTMLElement,
  files: File[],
): Promise<void> {
  dropZone(root).dispatchEvent(
    new CustomEvent("wuik-files-selected", {
      detail: {
        files,
        paths: files.map((file) => file.webkitRelativePath || file.name),
      },
    }),
  );
  await vi.waitFor(() => {
    if (status(root).textContent === "Reading…")
      throw new Error("still loading");
  });
}

describe("renderLifebarFolderInput", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows a folder-specific prompt in the idle state, not a generic file prompt", () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, { onLoaded: vi.fn() });

    expect(root.textContent?.toLowerCase()).toContain("folder");
    expect(dropZone(root).hasAttribute("directory")).toBe(true);
  });

  it("auto-loads and reports success when exactly one candidate is picked", async () => {
    const onLoaded = vi.fn();
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded,
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
    });

    const pickedFile = withRelativePath(
      makeFile("fight.def"),
      "pack/fight.def",
    );
    await selectViaPicker(root, [pickedFile]);

    expect(onLoaded).toHaveBeenCalledWith({
      relativePath: "pack/fight.def",
      files: [{ file: pickedFile, relativePath: "pack/fight.def" }],
      document: {
        sections: [
          {
            name: "Files",
            entries: [{ key: "font1", value: "font.def", line: 2 }],
            line: 1,
          },
        ],
      },
      fileName: "fight.def",
      source: new Uint8Array(
        new TextEncoder().encode("[Files]\nfont1 = font.def"),
      ),
    });
    expect(status(root).textContent).toContain("fight.def");
    expect(status(root).textContent).toContain("1 section");
  });

  it("counts every section of the file, a section no app recognizes included, and skips none", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      fileOptions: {
        ...defFileOptions("[Debug Overlay]\nenabled = 1"),
      },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
    ]);

    expect(status(root).textContent).toContain("1 section");
    expect(status(root).textContent).not.toContain("skipped");
  });

  it("shows a distinct error when the selected folder is empty", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, { onLoaded: vi.fn() });

    await selectViaPicker(root, []);

    expect(status(root).textContent?.toLowerCase()).toContain("empty");
  });

  it("shows a distinct error when the folder has no candidate lifebar file", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, { onLoaded: vi.fn() });

    await selectViaPicker(root, [
      withRelativePath(makeFile("font.fnt"), "pack/font.fnt"),
    ]);

    expect(status(root).textContent?.toLowerCase()).toContain("no");
    expect(status(root).textContent?.toLowerCase()).toContain(".def");
  });

  it("prompts with a radio group when several .def files exist and none is the fight.def, and does not auto-load", async () => {
    const onLoaded = vi.fn();
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded,
      fileOptions: { ...defFileOptions("[Round Time]\nvalue = 1") },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("lifebar-a.def"), "pack/lifebar-a.def"),
      withRelativePath(makeFile("lifebar-b.def"), "pack/alt/lifebar-b.def"),
    ]);

    const options = root.querySelectorAll("wuik-radio-option");
    expect(options).toHaveLength(2);
    expect(root.textContent).toContain("pack/lifebar-a.def");
    expect(root.textContent).toContain("pack/alt/lifebar-b.def");
    expect(onLoaded).not.toHaveBeenCalled();

    const confirmButton = root.querySelector(
      "wuik-button[data-action='confirm-selection']",
    ) as HTMLElement;
    expect(confirmButton.hasAttribute("disabled")).toBe(true);

    root
      .querySelector("wuik-radio-group")
      ?.dispatchEvent(
        new CustomEvent("wuik-change", { detail: { value: "1" } }),
      );
    expect(confirmButton.hasAttribute("disabled")).toBe(false);

    confirmButton.dispatchEvent(new Event("click", { bubbles: true }));
    await vi.waitFor(() => {
      expect(onLoaded).toHaveBeenCalled();
    });

    expect(onLoaded).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: "lifebar-b.def" }),
    );
  });

  it("reports a read failure distinctly from a parse failure", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      fileOptions: {
        readFileBytes: async () => {
          throw new Error("disk gremlin");
        },
      },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
    ]);

    expect(status(root).textContent).toContain("disk gremlin");
    expect(status(root).textContent?.toLowerCase()).toContain("read");
  });

  it("reports a parse failure naming the file when the lifebar library cannot start", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      fileOptions: {
        readFileBytes: async () => new Uint8Array(),
        bridgeOptions: {
          fetchWasmExecSource: async () => {
            throw new Error("assets missing");
          },
        },
      },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
    ]);

    expect(status(root).textContent?.toLowerCase()).toContain("parse");
    expect(status(root).textContent).toContain("fight.def");
    expect(status(root).textContent).toContain("assets missing");
  });

  it("auto-loads the fight.def of a folder that also holds font and other .def files", async () => {
    const onLoaded = vi.fn();
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded,
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("VPHD_Name.def"), "VHD/font/VPHD_Name.def"),
      withRelativePath(makeFile("fight.def"), "VHD/fight.def"),
      withRelativePath(makeFile("VPHD_Time.def"), "VHD/font/VPHD_Time.def"),
    ]);

    expect(onLoaded).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: "fight.def" }),
    );
    expect(root.querySelector("wuik-radio-group")).toBeNull();
  });

  it("puts the drop zone in its error look when the folder could not be loaded, and clears it on reset", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, { onLoaded: vi.fn() });

    await selectViaPicker(root, [
      withRelativePath(makeFile("font.fnt"), "pack/font.fnt"),
    ]);
    expect(dropZone(root).getAttribute("error")).toBe(
      "This folder could not be loaded.",
    );

    (
      root.querySelector("wuik-button[data-action='reset']") as HTMLElement
    ).click();

    expect(dropZone(root).hasAttribute("error")).toBe(false);
  });

  it("resolves and reports the sole sprite sheet found in the same folder", async () => {
    const onSpriteSheetResolved = vi.fn();
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      onSpriteSheetResolved,
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
      spriteSheetOptions: {
        readFileBytes: async () => new Uint8Array([1, 2, 3]),
        loadSpriteSheet: async () => ({
          ok: true,
          spriteGroups: [{ index: 0, sprites: [] }],
        }),
      },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
      withRelativePath(makeFile("p1.sff"), "pack/p1.sff"),
    ]);
    await vi.waitFor(() => {
      expect(onSpriteSheetResolved).toHaveBeenCalled();
    });

    expect(onSpriteSheetResolved).toHaveBeenCalledWith({
      status: "success",
      fileName: "p1.sff",
      relativePath: "pack/p1.sff",
      sffBytes: new Uint8Array([1, 2, 3]),
      spriteGroups: [{ index: 0, sprites: [] }],
    });
    expect(status(root).textContent).toContain("p1.sff");
    expect(status(root).textContent).toContain("1 group");
  });

  it("reports no sprite sheet found without treating it as an error", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
    ]);
    await vi.waitFor(() => {
      expect(status(root).textContent?.toLowerCase()).toContain(
        "no sprite sheet",
      );
    });

    expect(
      status(root).classList.contains("lifebar-folder-input__status--error"),
    ).toBe(false);
  });

  it("reports multiple sprite sheets found without picking one or blocking the lifebar load", async () => {
    const onLoaded = vi.fn();
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded,
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
      withRelativePath(makeFile("p1.sff"), "pack/p1.sff"),
      withRelativePath(makeFile("p2.sff"), "pack/p2.sff"),
    ]);

    expect(onLoaded).toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(status(root).textContent?.toLowerCase()).toContain("multiple");
    });
  });

  it("shows a distinct, clearly-flagged error when the sprite sheet fails to parse", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
      spriteSheetOptions: {
        readFileBytes: async () => new Uint8Array([1]),
        loadSpriteSheet: async () => ({
          ok: false,
          error: "sff: not a .sff file: unexpected signature",
        }),
      },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
      withRelativePath(makeFile("p1.sff"), "pack/p1.sff"),
    ]);
    await vi.waitFor(() => {
      expect(status(root).textContent).toContain("p1.sff");
    });

    expect(status(root).textContent?.toLowerCase()).toContain("parse");
    expect(
      status(root).classList.contains("lifebar-folder-input__status--error"),
    ).toBe(true);
  });

  it("always offers a way to choose a different folder once a result is shown", async () => {
    const root = document.createElement("div");
    renderLifebarFolderInput(root, {
      onLoaded: vi.fn(),
      fileOptions: { ...defFileOptions("[Files]\nfont1 = font.def") },
    });

    await selectViaPicker(root, [
      withRelativePath(makeFile("fight.def"), "pack/fight.def"),
    ]);

    const resetButton = root.querySelector(
      "wuik-button[data-action='reset']",
    ) as HTMLElement;
    expect(resetButton).not.toBeNull();

    resetButton.click();

    expect(status(root).textContent).toBe("");
    expect(resetButton.hidden).toBe(true);
  });

  describe("localization", () => {
    afterEach(async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("en");
      window.localStorage.clear();
    });

    it("translates the static labels through the active locale's catalog", async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("fr");
      const root = document.createElement("div");

      renderLifebarFolderInput(root, { onLoaded: vi.fn() });

      expect(root.textContent).toContain(
        "Sélectionnez un dossier de barre de vie",
      );
      expect(root.textContent).toContain(
        "…ou glissez-déposez un dossier de barre de vie ici",
      );
    });

    it("re-renders an already-shown success status message in place when the locale changes", async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("en");
      const root = document.createElement("div");
      renderLifebarFolderInput(root, {
        onLoaded: vi.fn(),
        fileOptions: {
          ...defFileOptions("[Files]\nfont1 = font.def"),
        },
      });

      await selectViaPicker(root, [
        withRelativePath(makeFile("fight.def"), "pack/fight.def"),
      ]);
      expect(status(root).textContent).toContain("1 section.");

      await instance.changeLanguage("fr");

      expect(status(root).textContent).toContain("chargé");
      expect(status(root).textContent).toContain("1 section.");
    });

    it("translates an error status message end-to-end", async () => {
      const instance = await initAppI18n();
      await instance.changeLanguage("fr");
      const root = document.createElement("div");
      renderLifebarFolderInput(root, { onLoaded: vi.fn() });

      await selectViaPicker(root, [
        withRelativePath(makeFile("font.fnt"), "pack/font.fnt"),
      ]);

      expect(status(root).textContent).toContain(
        "Aucun fichier de barre de vie au format .def trouvé",
      );
    });
  });
});
