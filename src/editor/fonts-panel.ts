// The lifebar's fonts in one place: each font of `[Files]` with its number, its
// file, what the library makes of it, the keys that use it (or that none does),
// and a sample drawn with its own glyphs: the standard text, the text of the
// elements that use it, and every bank. A font can be replaced by another file
// of the folder or one of the user's, and a new one added. The same list, in
// "pick" mode, chooses the font of an element.
import { t } from "../i18n/i18n.ts";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { ViewFileProblem, ViewFont } from "../wasm/lifebar-bridge.ts";
import {
  type FontCatalogEntry,
  readFontCatalog,
  sampleTextsOf,
} from "./font-catalog.ts";

/** The most banks a font shows a sample of. */
const MAX_BANK_SAMPLES = 8;
const BANK_TEXT = "0123456789";

export interface FontsPanelOptions {
  document: LifebarDocument;
  problems: readonly ViewFileProblem[];
  drawn: readonly ViewFont[];
  /** Draws a sample; `false` when it cannot (the canvas is then hidden). */
  drawSample(
    canvas: HTMLCanvasElement,
    font: number,
    bank: number,
    text: string,
  ): boolean;
  /** Draws a sample of a TrueType font from its file (the browser's drawing, not the game's); `false` when it cannot. */
  drawTrueType?(canvas: HTMLCanvasElement, file: string, text: string): boolean;
  /** The font files of the folder (their paths from the lifebar's folder), to replace a font with. */
  folderFonts: readonly string[];
  /** The TrueType file each font .def of [Files] names, by the value written in [Files]. */
  trueTypeFiles?: ReadonlyMap<string, string>;
  /** What the library said of a font file it refused, shown at the top of the tab. */
  message?: string;
  /** Font files made by a choice and not yet written beside the lifebar. */
  pendingFiles?: readonly string[];
  /** Writes them beside the lifebar. */
  onSavePending?(): void;
  /** "pick": the fonts are offered to choose from (`onPick`); "manage": to replace and add. */
  mode: "manage" | "pick";
  /** The font the key holds, marked in pick mode. */
  current?: number;
  onPick?(font: number): void;
  onReplace?(font: FontCatalogEntry, file: string): void;
  /** A file the user added stands for `font` (a new font when `null`). */
  onAddFile?(font: FontCatalogEntry | null, file: File): void;
  /** A new fontN naming `file`. */
  onAddFont?(file: string): void;
}

function textOf(key: string, fallback: string, vars?: Record<string, string>) {
  return t(key, fallback, vars);
}

function stateText(font: FontCatalogEntry): string {
  switch (font.state) {
    case "drawn":
      return textOf("fonts.state.drawn", "Drawn");
    case "missing":
      return textOf("fonts.state.missing", "Not found: {{error}}", {
        error: font.problem ?? "",
      });
    case "truetypeDef":
      return textOf(
        "fonts.state.truetypeDef",
        "A TrueType font through its .def: Ikemen GO draws it, this preview prints its texts in its built-in font. The sample is the browser's drawing of the file.",
      );
    case "standIn":
      return textOf(
        "fonts.state.standIn",
        "A font Ikemen GO has itself. The preview draws a font of ours of the same size in its place: the game's own letters differ.",
      );
    case "engine":
      return textOf(
        "fonts.state.engine",
        "A font Ikemen GO has itself: the game finds it, so it need not be beside the lifebar. The preview does not draw it.",
      );
    case "truetype":
      return textOf(
        "fonts.state.truetype",
        "A TrueType file named directly: Ikemen GO does not read it that way, so nothing is drawn in the game. Name a font .def (Type = truetype, File = this file) instead. The sample is the browser's drawing of the file.",
      );
    case "notDrawn":
      return textOf("fonts.state.notDrawn", "Loaded, with no glyph to draw");
  }
}

function measures(font: FontCatalogEntry): string | null {
  const view = font.view;
  if (view === null) return null;
  return textOf(
    "fonts.measures",
    "Glyphs {{w}} × {{h}}, spacing {{spacing}}, {{banks}} bank(s), {{glyphs}} characters",
    {
      w: String(view.size[0]),
      h: String(view.size[1]),
      spacing: String(view.spacing[0]),
      banks: String(view.banks),
      glyphs: String(view.glyphs),
    },
  );
}

function usage(font: FontCatalogEntry): string {
  if (font.uses.length === 0) {
    return textOf("fonts.unused", "No element uses this font.");
  }
  const keys = font.uses.map((use) => `[${use.section}] ${use.key}`).join(", ");
  return textOf("fonts.usedBy", "Used by {{count}} key(s): {{keys}}", {
    count: String(font.uses.length),
    keys,
  });
}

function sampleCanvas(
  options: FontsPanelOptions,
  font: number,
  bank: number,
  text: string,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.className = "fonts-panel__sample";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", text);
  if (!options.drawSample(canvas, font, bank, text)) canvas.hidden = true;
  return canvas;
}

function samples(
  options: FontsPanelOptions,
  font: FontCatalogEntry,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "fonts-panel__samples";
  if (font.state === "truetype" || font.state === "truetypeDef") {
    for (const text of sampleTextsOf(font, options.document)) {
      const canvas = document.createElement("canvas");
      canvas.className = "fonts-panel__sample";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", text);
      if (!options.drawTrueType?.(canvas, font.trueTypeFile ?? font.file, text))
        canvas.hidden = true;
      wrap.appendChild(canvas);
    }
    return wrap;
  }
  if (font.state !== "drawn" && font.state !== "standIn") return wrap;
  for (const text of sampleTextsOf(font, options.document)) {
    wrap.appendChild(sampleCanvas(options, font.number, 0, text));
  }
  const banks = Math.min(font.view?.banks ?? 0, MAX_BANK_SAMPLES);
  if (banks > 1) {
    for (let bank = 0; bank < banks; bank += 1) {
      const row = document.createElement("div");
      row.className = "fonts-panel__bank";
      const label = document.createElement("span");
      label.textContent = textOf("fonts.bank", "Bank {{n}}", {
        n: String(bank),
      });
      const sample = sampleCanvas(options, font.number, bank, BANK_TEXT);
      sample.setAttribute("aria-label", `${label.textContent}: ${BANK_TEXT}`);
      row.append(label, sample);
      wrap.appendChild(row);
    }
  }
  return wrap;
}

function fileChooser(
  options: FontsPanelOptions,
  font: FontCatalogEntry | null,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "fonts-panel__replace";
  const choose = (path: string): void => {
    if (path === "") return;
    if (font === null) {
      options.onAddFont?.(path);
    } else {
      options.onReplace?.(font, path);
    }
  };
  const select = document.createElement("wuik-select");
  select.dataset.action = font === null ? "add-font-file" : "replace-font";
  const label =
    font === null
      ? textOf("fonts.addFromFolder", "Add a font of the folder…")
      : textOf("fonts.replaceWith", "Replace with…");
  select.setAttribute("aria-label", label);
  select.appendChild(new Option(label, ""));
  for (const path of options.folderFonts) {
    if (font !== null && path === font.file) continue;
    select.appendChild(new Option(path, path));
  }
  select.setAttribute("value", "");
  select.addEventListener("wuik-change", (event) => {
    choose(String((event as CustomEvent<{ value: string }>).detail.value));
  });
  wrap.appendChild(select);

  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".fnt,.def,.ttf,.otf,.sff";
  input.hidden = true;
  input.dataset.action = "font-file-input";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file !== undefined) options.onAddFile?.(font, file);
    input.value = "";
  });
  const own = document.createElement("wuik-button");
  own.setAttribute("variant", "secondary");
  own.dataset.action = "font-own-file";
  own.textContent = textOf("fonts.ownFile", "A file of yours…");
  own.addEventListener("click", () => input.click());
  wrap.append(own, input);
  return wrap;
}

function itemOf(
  options: FontsPanelOptions,
  font: FontCatalogEntry,
): HTMLElement {
  const item = document.createElement("section");
  item.className = "fonts-panel__font";
  item.dataset.font = String(font.number);
  item.dataset.state = font.state;
  if (options.mode === "pick" && options.current === font.number) {
    item.dataset.current = "";
  }

  const head = document.createElement("div");
  head.className = "fonts-panel__head";
  const title = document.createElement("h3");
  title.className = "fonts-panel__title";
  title.textContent = textOf("fonts.item", "Font {{n}}", {
    n: String(font.number),
  });
  const file = document.createElement("code");
  file.className = "fonts-panel__file";
  file.textContent = font.file;
  head.append(title, file);
  if (options.mode === "pick") {
    const use = document.createElement("wuik-button");
    use.dataset.action = "use-font";
    use.textContent = textOf("fonts.use", "Use");
    use.setAttribute(
      "aria-label",
      textOf("fonts.useFont", "Use font {{n}}", { n: String(font.number) }),
    );
    use.addEventListener("click", () => options.onPick?.(font.number));
    head.appendChild(use);
  }
  item.appendChild(head);

  const state = document.createElement("p");
  state.className = "fonts-panel__state";
  state.textContent = stateText(font);
  item.appendChild(state);
  const detail = measures(font);
  if (detail !== null) {
    const line = document.createElement("p");
    line.className = "fonts-panel__measures";
    line.textContent = detail;
    item.appendChild(line);
  }
  const used = document.createElement("p");
  used.className = "fonts-panel__usage";
  used.dataset.used = String(font.uses.length > 0);
  used.textContent = usage(font);
  item.append(used, samples(options, font));
  if (options.mode === "manage") item.appendChild(fileChooser(options, font));
  return item;
}

/** Renders the fonts of the lifebar into `root`, replacing its previous content. */
export function renderFontsPanel(
  root: HTMLElement,
  options: FontsPanelOptions,
): void {
  root.replaceChildren();
  const catalog = readFontCatalog(
    options.document,
    options.problems,
    options.drawn,
    options.trueTypeFiles,
  );
  const list = document.createElement("div");
  list.className = "fonts-panel";
  if (catalog.length === 0) {
    const empty = document.createElement("wuik-empty-state");
    empty.setAttribute("heading", textOf("fonts.noneHeading", "No fonts"));
    empty.textContent = textOf(
      "fonts.none",
      "This lifebar names no font in [Files].",
    );
    list.appendChild(empty);
  }
  if (options.message !== undefined && options.message !== "") {
    const refused = document.createElement("p");
    refused.className = "fonts-panel__message";
    refused.setAttribute("role", "alert");
    refused.textContent = textOf(
      "fonts.refused",
      "This font file cannot be used: {{error}}",
      { error: options.message },
    );
    list.appendChild(refused);
  }
  const pending = options.pendingFiles ?? [];
  if (pending.length > 0) {
    const box = document.createElement("section");
    box.className = "fonts-panel__pending";
    const text = document.createElement("p");
    text.textContent = textOf(
      "fonts.pending",
      "Font files to write beside the lifebar: {{files}}",
      { files: pending.join(", ") },
    );
    const save = document.createElement("wuik-button");
    save.setAttribute("variant", "primary");
    save.dataset.action = "save-font-files";
    save.textContent = textOf(
      "fonts.savePending",
      "Save the font files beside the lifebar…",
    );
    save.addEventListener("click", () => options.onSavePending?.());
    box.append(text, save);
    list.appendChild(box);
  }
  for (const font of catalog) list.appendChild(itemOf(options, font));
  if (options.mode === "manage") {
    const add = document.createElement("section");
    add.className = "fonts-panel__add";
    const note = document.createElement("p");
    note.textContent = textOf(
      "fonts.addNote",
      "A new font is written as the next fontN of [Files]. A file of yours is not in your folder: copy it beside the lifebar before you use the saved file.",
    );
    add.append(note, fileChooser(options, null));
    list.appendChild(add);
  }
  root.appendChild(list);
}
