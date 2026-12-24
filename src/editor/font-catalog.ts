// The fonts a lifebar names in `[Files]` (`font3 = font/num.fnt`), what the
// library says of each (drawn, not found, no glyphs to draw) and which keys use
// it (`p1.name.font = 3,0,1`). Pure: the fonts panel shows it.
import type { LifebarDocument } from "../lifebar/document.ts";
import type { ViewFileProblem, ViewFont } from "../wasm/lifebar-bridge.ts";

export type FontState =
  /** The library draws its glyphs. */
  | "drawn"
  /** The library could not load its file. */
  | "missing"
  /** A TrueType file named directly in [Files]: Ikemen GO does not read a font that way. */
  | "truetype"
  /** A TrueType font reached through its font .def, as Ikemen GO reads it: the game draws it, this preview prints its texts in its built-in font. */
  | "truetypeDef"
  /** The library draws it with a font of its own in place of one of the game's: the cell is the game's, the glyphs are not. */
  | "standIn"
  /** One of the fonts Ikemen GO ships in its own font folder: the game has it, the folder of the lifebar need not. */
  | "engine"
  /** Loaded without glyphs to draw. */
  | "notDrawn";

export interface FontUse {
  section: string;
  sectionIndex: number;
  key: string;
  entryIndex: number;
}

export interface FontCatalogEntry {
  number: number;
  /** What `fontN =` says, as written. */
  file: string;
  /** Where the `fontN` line is, in the document. */
  sectionIndex: number;
  entryIndex: number;
  state: FontState;
  /** The TrueType file a font .def names, the one a sample is drawn from; `null` for any other font. */
  trueTypeFile: string | null;
  /** The library's message for a font it could not load. */
  problem: string | null;
  /** What the library says of a drawn font. */
  view: ViewFont | null;
  uses: FontUse[];
}

/** The standard text of a sample. */
export const STANDARD_SAMPLE = "0123456789 ROUND FIGHT!";

/** The font number a key such as `p1.name.font = 3,0,1` names, `null` for a value that does not start with one. */
export function fontNumberOf(value: string): number | null {
  const first = value.split(",")[0].trim();
  if (!/^\d+$/.test(first)) return null;
  return Number(first);
}

function isTrueType(file: string): boolean {
  return /\.(ttf|otf)\s*$/i.test(file);
}

/** The font definitions of Ikemen GO's own `font/` folder that a lifebar may name without carrying them. */
function isEngineFont(file: string): boolean {
  return /^(font\/)?(default-3x5(-bold)?|debug)\.def$/i.test(file.trim());
}

function stateOf(
  file: string,
  problem: ViewFileProblem | undefined,
  view: ViewFont | undefined,
  trueTypeFile: string | undefined,
): FontState {
  if (problem !== undefined && isEngineFont(file)) return "engine";
  if (problem === undefined && trueTypeFile !== undefined) return "truetypeDef";
  if (view?.standIn === true) return "standIn";
  if (problem !== undefined) return "missing";
  if (view !== undefined) return "drawn";
  if (isTrueType(file)) return "truetype";
  return "notDrawn";
}

/** The fonts of `[Files]` by number, with their state and the keys that use them. */
export function readFontCatalog(
  source: LifebarDocument,
  problems: readonly ViewFileProblem[],
  drawn: readonly ViewFont[],
  trueTypeFiles: ReadonlyMap<string, string> = new Map(),
): FontCatalogEntry[] {
  const filesIndex = source.sections.findIndex(
    (section) => section.name.trim().toLowerCase() === "files",
  );
  if (filesIndex < 0) return [];
  const catalog: FontCatalogEntry[] = [];
  source.sections[filesIndex].entries.forEach((entry, entryIndex) => {
    const match = entry.key
      .trim()
      .toLowerCase()
      .match(/^font(\d+)$/);
    if (match === null) return;
    const number = Number(match[1]);
    const problem = problems.find(
      (p) => p.key.toLowerCase() === `font${number}`,
    );
    const view = drawn.find((font) => font.number === number);
    const file = entry.value.trim();
    catalog.push({
      number,
      file,
      sectionIndex: filesIndex,
      entryIndex,
      state: stateOf(file, problem, view, trueTypeFiles.get(file)),
      trueTypeFile: trueTypeFiles.get(file) ?? null,
      problem: problem?.error ?? null,
      view: view ?? null,
      uses: [],
    });
  });
  catalog.sort((a, b) => a.number - b.number);
  source.sections.forEach((section, sectionIndex) => {
    section.entries.forEach((entry, entryIndex) => {
      if (!/(^|\.)font$/i.test(entry.key.trim())) return;
      const number = fontNumberOf(entry.value);
      const font = catalog.find((candidate) => candidate.number === number);
      if (font === undefined) return;
      font.uses.push({
        section: section.name,
        sectionIndex,
        key: entry.key.trim(),
        entryIndex,
      });
    });
  });
  return catalog;
}

/** A text of an element as a match would show it: the counts filled in, one line. */
function filled(text: string): string {
  return text
    .replace(/%i/g, "6")
    .replace(/%d/g, "123")
    .replace(/%p/g, "45")
    .replace(/\\n/g, " ")
    .trim();
}

/**
 * The texts a font's sample shows: the standard one, then the text of each
 * element that uses the font (`team1.text.font` with `team1.text.text` beside
 * it), the combo's counts filled in.
 */
export function sampleTextsOf(
  font: FontCatalogEntry,
  source: LifebarDocument,
): string[] {
  const texts = [STANDARD_SAMPLE];
  for (const use of font.uses) {
    const entries = source.sections[use.sectionIndex].entries;
    const textKey = use.key.replace(/font$/i, "text").toLowerCase();
    const text = entries.find(
      (entry) => entry.key.trim().toLowerCase() === textKey,
    );
    if (text === undefined) continue;
    const shown = filled(text.value);
    if (shown !== "" && !texts.includes(shown)) texts.push(shown);
  }
  return texts;
}

/** Where a new font goes: its key (the next free number), the section and the index of the line. `null` without `[Files]`. */
export function fontInsertion(
  source: LifebarDocument,
): { sectionIndex: number; at: number; key: string } | null {
  const sectionIndex = source.sections.findIndex(
    (section) => section.name.trim().toLowerCase() === "files",
  );
  if (sectionIndex < 0) return null;
  const entries = source.sections[sectionIndex].entries;
  let highest = 0;
  let at = entries.length;
  entries.forEach((entry, index) => {
    const match = entry.key
      .trim()
      .toLowerCase()
      .match(/^font(\d+)$/);
    if (match === null) return;
    highest = Math.max(highest, Number(match[1]));
    at = index + 1;
  });
  return { sectionIndex, at, key: `font${highest + 1}` };
}

/** `file` as `[Files]` writes it: from the folder of the lifebar file `defPath` when it is under it. */
export function relativeFontPath(defPath: string, file: string): string {
  const slash = defPath.lastIndexOf("/");
  if (slash < 0) return file;
  const folder = defPath.slice(0, slash + 1);
  if (file.startsWith(folder)) return file.slice(folder.length);
  return file;
}
