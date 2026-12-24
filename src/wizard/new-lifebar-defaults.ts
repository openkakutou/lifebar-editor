// Pure data builders for the New Lifebar Wizard (backlog item 006) — no
// DOM, no document-store dependency, so every default/template is
// independently unit-testable. See
// .vibe/decisions/006-new-lifebar-wizard-defaults-and-unsaved-changes-guard.md
// for why a template's sprite-reference entries use the empty-string
// "unset" sentinel rather than a fabricated group/image pair.
import type { LifebarDocument } from "../lifebar/document.ts";

/**
 * A brand-new lifebar from scratch: no sections at all. The shared
 * `lifebar` library never requires a minimum set of sections (a generic,
 * unevaluated section/entry list with nothing enforced), so an empty
 * section list is already a minimal *valid* document — the user adds their
 * own sections from the elements editor.
 */
export function createBlankLifebar(): LifebarDocument {
  return { sections: [] };
}

export interface LifebarTemplate {
  id: string;
  label: string;
  /** Builds a fresh, independently-mutable document every call. */
  build: () => LifebarDocument;
}

// Every section and entry of a template has `line: 0`: it has no source
// line, and the library's write adds each such item to the new file.

/**
 * A starter template's example lifebar, made of the sections Ikemen GO needs to
 * start a match, which crashes without [Simul Lifebar], [Turns Lifebar] and
 * [WinIcon] (the loader fills in the other team modes only), with the position
 * of each side's elements and the sprite sheet's name. It names no sprite: a reference left
 * empty would stop the first save, and the person picks them from the sheet.
 */
export const LIFEBAR_TEMPLATES: readonly LifebarTemplate[] = [
  {
    id: "basic-life-power",
    label: "Basic life/power bars",
    build: () => ({
      sections: [
        section("Info", [["localcoord", "320, 240"]]),
        section("Files", [
          ["sff", "fight.sff"],
          ["font1", "font/default-3x5-bold.def"],
        ]),
        section("Lifebar", BAR_KEYS),
        section("Simul Lifebar", BAR_KEYS),
        section("Turns Lifebar", BAR_KEYS),
        section("Powerbar", [
          ["p1.pos", "12, 30"],
          ["p1.range.x", "0, 100"],
          ["p2.pos", "308, 30"],
          ["p2.range.x", "0, -100"],
        ]),
        section("Face", FACE_KEYS),
        section("Simul Face", FACE_KEYS),
        section("Turns Face", FACE_KEYS),
        section("Name", NAME_KEYS),
        section("Simul Name", NAME_KEYS),
        section("Turns Name", NAME_KEYS),
        section("Time", [
          ["pos", "160, 12"],
          ["framespercount", "60"],
          ["counter.font", "1, 0, 0"],
        ]),
        section("Combo", [
          ["team1.pos", "10, 70"],
          ["team1.counter.font", "1, 0, 1"],
          ["team1.text.font", "1, 0, 1"],
          ["team1.text.text", "hits"],
          ["team2.pos", "310, 70"],
          ["team2.counter.font", "1, 0, -1"],
          ["team2.text.font", "1, 0, -1"],
          ["team2.text.text", "hits"],
        ]),
        section("Round", ROUND_KEYS),
        section("WinIcon", [
          ["p1.pos", "20, 40"],
          ["p2.pos", "300, 40"],
        ]),
      ],
    }),
  },
];

const BAR_KEYS: [string, string][] = [
  ["p1.pos", "12, 10"],
  ["p1.range.x", "0, 100"],
  ["p2.pos", "308, 10"],
  ["p2.range.x", "0, -100"],
];
const FACE_KEYS: [string, string][] = [
  ["p1.pos", "6, 6"],
  ["p2.pos", "314, 6"],
];
const NAME_KEYS: [string, string][] = [
  ["p1.pos", "40, 8"],
  ["p1.name.font", "1, 0, 1"],
  ["p2.pos", "280, 8"],
  ["p2.name.font", "1, 0, -1"],
];
// The calls are texts in font 1, the game's own: a sprite alone would be a held
// frame that ends at its first tick (common.go AnimTextSnd.End), so each call
// names the ticks it shows.
const ROUND_KEYS: [string, string][] = [
  ["pos", "160, 100"],
  ["round.default.font", "1, 0, 0"],
  ["round.default.text", "Round %i"],
  ["round.default.scale", "3, 3"],
  ["round.default.displaytime", "40"],
  ["fight.time", "45"],
  ["fight.font", "1, 0, 0"],
  ["fight.text", "FIGHT!"],
  ["fight.scale", "4, 4"],
  ["fight.displaytime", "40"],
  ["ko.font", "1, 0, 0"],
  ["ko.text", "KO"],
  ["ko.scale", "4, 4"],
  ["ko.displaytime", "60"],
  ["win.time", "60"],
  ["win.font", "1, 0, 0"],
  ["win.text", "%s wins"],
  ["win.scale", "3, 3"],
  ["win.displaytime", "120"],
];

/** A section to add: the name Ikemen GO reads, with its keys (line 0: new to the file). */
function section(name: string, keys: [string, string][]) {
  return {
    name,
    line: 0,
    entries: keys.map(([key, value]) => ({ key, value, line: 0 })),
  };
}
