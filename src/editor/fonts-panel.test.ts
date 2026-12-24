import "@openkakutou/web-ui-kit";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { ViewFileProblem, ViewFont } from "../wasm/lifebar-bridge.ts";
import { type FontsPanelOptions, renderFontsPanel } from "./fonts-panel.ts";

function lifebar(): LifebarDocument {
  return {
    sections: [
      {
        name: "Files",
        line: 1,
        entries: [
          { key: "font1", value: "font/num.fnt", line: 2 },
          { key: "font2", value: "font/gone.fnt", line: 3 },
          { key: "font3", value: "font/unused.fnt", line: 4 },
          { key: "font4", value: "font/title.ttf", line: 5 },
        ],
      },
      {
        name: "Combo",
        line: 5,
        entries: [
          { key: "team1.text.font", value: "1,0,1", line: 6 },
          { key: "team1.text.text", value: "%i HITS!", line: 7 },
          { key: "p1.name.font", value: "4,0,1", line: 8 },
          { key: "p1.name.text", value: "Kung Fu", line: 9 },
        ],
      },
    ],
  };
}

const view = (number: number, banks: number): ViewFont => ({
  number,
  size: [9, 13],
  spacing: [1, 0],
  offset: [0, 0],
  banks,
  spriteBanks: false,
  glyphs: 12,
});
const problems: ViewFileProblem[] = [
  {
    key: "font2",
    name: "font/gone.fnt",
    error: "file not found",
    refusesLifebar: false,
  },
];

function render(extra: Partial<FontsPanelOptions> = {}) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const drawSample = vi.fn(() => true);
  renderFontsPanel(root, {
    document: lifebar(),
    problems,
    drawn: [view(1, 3), view(3, 1)],
    drawSample,
    folderFonts: ["font/num.fnt", "font/big.fnt"],
    mode: "manage",
    ...extra,
  });
  return { root, drawSample };
}

const font = (root: HTMLElement, n: number) =>
  root.querySelector<HTMLElement>(
    `.fonts-panel__font[data-font="${n}"]`,
  ) as HTMLElement;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("renderFontsPanel", () => {
  it("lists the font files made by a choice and not yet written, and writes them on a click", () => {
    const onSavePending = vi.fn();
    const { root } = render({
      pendingFiles: ["font/noto.def", "font/noto.ttf"],
      onSavePending,
    });
    const pending = root.querySelector(".fonts-panel__pending");
    expect(pending?.textContent).toContain("font/noto.def, font/noto.ttf");
    root.querySelector<HTMLElement>("[data-action='save-font-files']")?.click();
    expect(onSavePending).toHaveBeenCalledTimes(1);
  });

  it("says why the library refused a font file, as an alert", () => {
    const { root } = render({ message: 'File "x.woff" is not a .ttf or .otf' });
    const alert = root.querySelector("[role='alert']");
    expect(alert?.textContent).toBe(
      'This font file cannot be used: File "x.woff" is not a .ttf or .otf',
    );
    expect(
      render({ message: "" }).root.querySelector("[role='alert']"),
    ).toBeNull();
  });

  it("shows nothing about files to write when there are none", () => {
    const { root } = render({ pendingFiles: [] });
    expect(root.querySelector(".fonts-panel__pending")).toBeNull();
  });

  it("lists each font of [Files] with its number, its file and its state, a missing one said so", () => {
    const { root } = render();

    expect(font(root, 1).querySelector(".fonts-panel__file")?.textContent).toBe(
      "font/num.fnt",
    );
    expect(font(root, 1).dataset.state).toBe("drawn");
    expect(font(root, 2).dataset.state).toBe("missing");
    expect(
      font(root, 2).querySelector(".fonts-panel__state")?.textContent,
    ).toBe("Not found: file not found");
  });

  it("titles each font with a level 3 heading and names each bank's sample by its bank", () => {
    const { root } = render();

    expect(font(root, 1).querySelector("h3")?.textContent).toBe("Font 1");
    expect(font(root, 1).querySelector("h4")).toBeNull();
    const names = Array.from(
      font(root, 1).querySelectorAll(".fonts-panel__bank canvas"),
      (canvas) => canvas.getAttribute("aria-label"),
    );
    expect(names).toEqual([
      "Bank 0: 0123456789",
      "Bank 1: 0123456789",
      "Bank 2: 0123456789",
    ]);
  });

  it("gives the measures of a drawn font and the keys that use it, and says when none does", () => {
    const { root } = render();

    expect(
      font(root, 1).querySelector(".fonts-panel__measures")?.textContent,
    ).toBe("Glyphs 9 × 13, spacing 1, 3 bank(s), 12 characters");
    expect(
      font(root, 1).querySelector(".fonts-panel__usage")?.textContent,
    ).toBe("Used by 1 key(s): [Combo] team1.text.font");
    expect(
      font(root, 3).querySelector(".fonts-panel__usage")?.textContent,
    ).toBe("No element uses this font.");
    expect(
      font(root, 3).querySelector<HTMLElement>(".fonts-panel__usage")?.dataset
        .used,
    ).toBe("false");
  });

  it("draws the standard text, the text of the elements that use the font, and every bank", () => {
    const { drawSample } = render();

    const calls = drawSample.mock.calls as unknown as [
      HTMLCanvasElement,
      number,
      number,
      string,
    ][];
    const drawn: [number, number, string][] = calls.map(
      ([, number, bank, text]) => [number, bank, text],
    );
    expect(drawn).toContainEqual([1, 0, "0123456789 ROUND FIGHT!"]);
    expect(drawn).toContainEqual([1, 0, "6 HITS!"]);
    expect(
      drawn
        .filter(([number, bank]) => number === 1 && bank > 0)
        .map(([, bank]) => bank),
    ).toEqual([1, 2]);
    expect(drawn.some(([number]) => number === 2)).toBe(false);
  });

  it("says plainly that a TrueType file named in [Files] is not read by Ikemen GO and its sample is the browser's drawing, and draws it from the font's file", () => {
    const drawTrueType = vi.fn(() => true);
    const { root } = render({ drawTrueType });

    expect(font(root, 4).dataset.state).toBe("truetype");
    expect(
      font(root, 4).querySelector(".fonts-panel__state")?.textContent,
    ).toBe(
      "A TrueType file named directly: Ikemen GO does not read it that way, so nothing is drawn in the game. Name a font .def (Type = truetype, File = this file) instead. The sample is the browser's drawing of the file.",
    );
    const calls = drawTrueType.mock.calls as unknown as [
      HTMLCanvasElement,
      string,
      string,
    ][];
    expect(calls.map(([, file, text]) => [file, text])).toEqual([
      ["font/title.ttf", "0123456789 ROUND FIGHT!"],
      ["font/title.ttf", "Kung Fu"],
    ]);
    expect(
      font(root, 4).querySelectorAll("canvas.fonts-panel__sample"),
    ).toHaveLength(2);
  });

  it("shows no sample of a TrueType font it cannot draw, the plain note kept", () => {
    const { root } = render({ drawTrueType: () => false });

    expect(
      font(root, 4).querySelector<HTMLCanvasElement>(
        "canvas.fonts-panel__sample",
      )?.hidden,
    ).toBe(true);
    expect(
      font(root, 4).querySelector(".fonts-panel__state")?.textContent,
    ).toContain("browser's drawing of the file");
  });

  it("hides a sample the library could not draw", () => {
    const { root } = render({ drawSample: () => false });

    expect(
      font(root, 1).querySelector<HTMLCanvasElement>(".fonts-panel__sample")
        ?.hidden,
    ).toBe(true);
  });

  it("replaces a font by a file of the folder, and offers none of its own file", () => {
    const onReplace = vi.fn();
    const { root } = render({ onReplace });
    const select = font(root, 1).querySelector<HTMLElement>(
      "wuik-select[data-action='replace-font']",
    );

    expect(
      Array.from(select?.querySelectorAll("option") ?? [], (o) => o.value),
    ).toEqual(["", "font/big.fnt"]);
    select?.dispatchEvent(
      new CustomEvent("wuik-change", {
        detail: { value: "font/big.fnt" },
        bubbles: true,
      }),
    );

    expect(onReplace).toHaveBeenCalledOnce();
    expect(onReplace.mock.calls[0][0].number).toBe(1);
    expect(onReplace.mock.calls[0][1]).toBe("font/big.fnt");
  });

  it("takes a file of the user's for a font, or for a new one", () => {
    const onAddFile = vi.fn();
    const { root } = render({ onAddFile });
    const file = new File(["x"], "mine.fnt");
    const give = (input: HTMLInputElement) => {
      Object.defineProperty(input, "files", {
        value: [file],
        configurable: true,
      });
      input.dispatchEvent(new Event("change"));
    };

    give(font(root, 3).querySelector("input[type=file]") as HTMLInputElement);
    give(
      root.querySelector(
        ".fonts-panel__add input[type=file]",
      ) as HTMLInputElement,
    );

    expect(
      onAddFile.mock.calls.map(([target, given]) => [
        target?.number ?? null,
        given.name,
      ]),
    ).toEqual([
      [3, "mine.fnt"],
      [null, "mine.fnt"],
    ]);
  });

  it("adds a font of the folder as a new one", () => {
    const onAddFont = vi.fn();
    const { root } = render({ onAddFont });
    const select = root.querySelector<HTMLElement>(
      ".fonts-panel__add wuik-select",
    );

    select?.dispatchEvent(
      new CustomEvent("wuik-change", {
        detail: { value: "font/big.fnt" },
        bubbles: true,
      }),
    );

    expect(onAddFont).toHaveBeenCalledExactlyOnceWith("font/big.fnt");
  });

  it("in pick mode offers a Use button per font and none of the managing controls, the current font marked", () => {
    const onPick = vi.fn();
    const { root } = render({ mode: "pick", current: 3, onPick });

    expect(root.querySelector(".fonts-panel__add")).toBeNull();
    expect(root.querySelector("[data-action='replace-font']")).toBeNull();
    expect(font(root, 3).hasAttribute("data-current")).toBe(true);
    font(root, 1)
      .querySelector<HTMLElement>("wuik-button[data-action='use-font']")
      ?.click();
    expect(onPick).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("says a lifebar names no font", () => {
    const { root } = render({ document: { sections: [] } });

    expect(root.querySelector("wuik-empty-state")?.textContent).toBe(
      "This lifebar names no font in [Files].",
    );
  });
});
