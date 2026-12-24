import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetCommandStackForTests } from "./document/command-stack-store.ts";
import { resetLifebarDocumentForTests } from "./document/lifebar-document-store.ts";
import { resetSffSpriteSheetForTests } from "./document/sff-sprite-sheet-store.ts";
import { initAppI18n } from "./i18n/i18n.ts";
import { renderApp } from "./main.ts";
import { fntWasmTestOptions } from "./wasm/fnt-wasm-test-options.ts";
import { resetLifebarBridgeForTests } from "./wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "./wasm/lifebar-wasm-test-options.ts";

// Its own file: the preview of the lifebar has to open for the Fonts tab to fill, which a
// file of its own does with a fresh module state, as it does when run alone.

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

function startFromTemplate(root: HTMLElement): void {
  root
    .querySelector<HTMLElement>('[data-action="new-lifebar-template"]')
    ?.click();
}

beforeEach(async () => {
  await initAppI18n();
  resetLifebarBridgeForTests();
  resetLifebarDocumentForTests();
  resetCommandStackForTests();
  resetSffSpriteSheetForTests();
  stubLifebarWasmFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("renderApp — a TrueType font chosen by its file", () => {
  it("is written as a font .def that names it, listed as files to write beside the lifebar, and written on a click", async () => {
    // The preview paints on a canvas, which jsdom does not have: a context that draws nothing.
    const noop: CanvasRenderingContext2D = new Proxy(
      {},
      { get: () => () => noop, set: () => true },
    ) as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(noop);
    // The browser loads a TrueType file as a FontFace for the sample.
    vi.stubGlobal(
      "FontFace",
      class {
        load() {
          return Promise.resolve(this);
        }
      },
    );
    Object.defineProperty(document, "fonts", {
      value: { add: () => undefined },
      configurable: true,
    });
    // The library draws the template's texts with glyphs, which the preview puts in ImageData.
    vi.stubGlobal(
      "ImageData",
      class {
        constructor(
          public data: Uint8ClampedArray,
          public width: number,
          public height: number,
        ) {}
      },
    );
    const root = document.createElement("div");
    document.body.appendChild(root);
    const saveFiles = vi.fn(async () => "saved" as const);
    renderApp(root, "0.1.0", {
      designTokensLoaded: () => true,
      workspace: {
        previewDelayMs: 10,
        saveFiles,
        fntBridgeOptions: fntWasmTestOptions,
      },
    });
    startFromTemplate(root);
    // The fonts tab is filled once the preview has opened the lifebar.
    await vi.waitFor(
      () =>
        expect(
          root.querySelector("input[data-action='font-file-input']"),
        ).not.toBeNull(),
      { timeout: 90_000 },
    );
    const input = root.querySelector<HTMLInputElement>(
      "input[data-action='font-file-input']",
    ) as HTMLInputElement;
    const file = new File([new Uint8Array([0, 1, 0, 0])], "Noto.ttf");
    Object.defineProperty(input, "files", { value: [file] });
    input.dispatchEvent(new Event("change"));

    await vi.waitFor(
      () =>
        expect(
          root.querySelector(".fonts-panel__pending")?.textContent,
        ).toContain("font/Noto.def, font/Noto.ttf"),
      { timeout: 90_000 },
    );
    const names = Array.from(
      root.querySelectorAll(".fonts-panel__file"),
      (code) => code.textContent,
    );
    expect(names).toContain("font/Noto.def");
    expect(names).not.toContain("font/Noto.ttf");

    root.querySelector<HTMLElement>("[data-action='save-font-files']")?.click();
    await vi.waitFor(() => expect(saveFiles).toHaveBeenCalledTimes(1));
    const saved = (
      saveFiles.mock.calls[0] as unknown as [
        { path: string; bytes: Uint8Array }[],
      ]
    )[0];
    expect(saved.map((f) => f.path)).toEqual([
      "font/Noto.def",
      "font/Noto.ttf",
    ]);
    expect(new TextDecoder().decode(saved[0].bytes)).toContain(
      "File = Noto.ttf",
    );
    await vi.waitFor(() =>
      expect(root.querySelector(".fonts-panel__pending")).toBeNull(),
    );
  }, 150_000);
});
