// The keys of `[Combo]` as the lifebar library reads them (`reader.combo`,
// `text`, `readLayout`, `readPalFX`, `counterShake`, `textShake` in
// `../lifebar/parse.go`, v0.16.0), with the kind of value each takes, so the
// fields panel can type them and say what a value is not. A key the library
// does not read has no type (`null`): it stays a plain text field.
import { t } from "../i18n/i18n.ts";

export type ComboKeyType =
  | {
      kind: "numbers";
      /** How many numbers the key reads at most. */
      count: number;
      /** Whole numbers only (`k.ints`) rather than decimals (`k.floats`). */
      integer: boolean;
      /** How many it takes at least (the font gives only its number, at a minimum). */
      min?: number;
      /** What each number is, for a pair or a triple of the main kind. */
      parts?: string[];
    }
  | { kind: "flag" }
  | { kind: "sign" }
  | { kind: "text" };

const ints = (count: number, min?: number): ComboKeyType => ({
  kind: "numbers",
  count,
  integer: true,
  ...(min === undefined ? {} : { min }),
});
const floats = (count: number): ComboKeyType => ({
  kind: "numbers",
  count,
  integer: false,
});

/** The keys of a layout, after its prefix (`readLayout`). */
const LAYOUT: Record<string, ComboKeyType> = {
  offset: floats(2),
  facing: { kind: "sign" },
  vfacing: { kind: "sign" },
  layerno: ints(1),
  scale: floats(2),
  xshear: floats(1),
  window: ints(4),
};

/** The keys of a palette effect, after `palfx.` (`readPalFX`). */
const PALFX: Record<string, ComboKeyType> = {
  time: ints(1),
  add: ints(3),
  mul: ints(3),
  sinadd: ints(4),
  sinmul: ints(4),
  sincolor: ints(2),
  sinhue: ints(2),
  invertall: { kind: "flag" },
  invertblend: ints(1),
  color: floats(1),
  hue: floats(1),
};

/** What an element (an animation or a sprite, with a layout) reads: `spr`, `anim`, layout and palette. */
const ELEMENT: Record<string, ComboKeyType> = {
  spr: ints(2),
  anim: ints(1),
  ...LAYOUT,
};

/** What a text reads (`text()`): its font, its text, layout and palette. */
const TEXT: Record<string, ComboKeyType> = {
  font: ints(7, 1),
  text: { kind: "text" },
  ...LAYOUT,
};

const SHAKE_VALUES = [
  "freq",
  "phase",
  "ampl",
  "scale",
  "dir",
  "diradd",
  "decay",
];

/** The keys of the team itself, after `teamN.`. */
const OWN: Record<string, ComboKeyType> = {
  pos: { kind: "numbers", count: 2, integer: true, parts: ["x", "y"] },
  "start.x": { kind: "numbers", count: 1, integer: false, parts: ["x"] },
  displaytime: ints(1),
  showspeed: floats(1),
  hidespeed: floats(1),
  autoalign: { kind: "flag" },
};

const FORMAT: Record<string, ComboKeyType> = {
  "format.decimal.places": ints(1),
  "format.decimal.separator": { kind: "text" },
};

const TEAM_PREFIX = /^team[12]\./;
const PART = /^(counter|text)(\d*)\.(.+)$/;
const ELEMENT_PART = /^(bg0|top)\.(.+)$/;

function ofPalfxOr(
  rest: string,
  own: Record<string, ComboKeyType>,
): ComboKeyType | null {
  if (rest.startsWith("palfx."))
    return PALFX[rest.slice("palfx.".length)] ?? null;
  return own[rest] ?? null;
}

function shakeType(part: string, rest: string): ComboKeyType | null {
  if (rest === "shake.time") return ints(1);
  if (rest.startsWith("shake.") && SHAKE_VALUES.includes(rest.slice(6))) {
    return floats(1);
  }
  if (part === "counter") {
    if (rest === "shake") return { kind: "flag" };
    if (rest === "time") return ints(1);
    if (rest === "mult") return floats(1);
  }
  return null;
}

/**
 * The type of the value of a key of a `[Combo]` (with or without its
 * `team1.`/`team2.` prefix: the MUGEN form is written without), `null` for a
 * key the library does not read.
 */
export function comboKeyType(key: string): ComboKeyType | null {
  const lower = key.trim().toLowerCase();
  if (lower in FORMAT) return FORMAT[lower];
  if (/^team\d\./.test(lower) && !TEAM_PREFIX.test(lower)) return null;
  const rest = lower.replace(TEAM_PREFIX, "");
  if (rest in OWN) return OWN[rest];
  const part = rest.match(PART);
  if (part !== null) {
    const [, name, variant, tail] = part;
    // The shakes are read for the counter and the text as they are, not for a variant.
    if (variant === "") {
      const shake = shakeType(name, tail);
      if (shake !== null) return shake;
    }
    // The counter is a text; the text is also an animation or a sprite.
    return ofPalfxOr(
      tail,
      name === "text"
        ? { ...TEXT, ...ELEMENT, font: TEXT.font, text: TEXT.text }
        : TEXT,
    );
  }
  const element = rest.match(ELEMENT_PART);
  if (element !== null) return ofPalfxOr(element[2], ELEMENT);
  return null;
}

/** What is wrong with `value` for a key of this type, in words; `null` when the library reads it. */
export function comboValueProblem(
  type: ComboKeyType,
  value: string,
): string | null {
  const text = value.trim();
  if (type.kind === "text") return null;
  if (type.kind === "flag") {
    if (/^[01]$/.test(text)) return null;
    return t("combo.problemFlag", "Write 0 or 1.");
  }
  if (type.kind === "sign") {
    if (text === "1" || text === "-1") return null;
    return t("combo.problemSign", "Write 1 or -1.");
  }
  const parts = text.split(",").map((part) => part.trim());
  const pattern = type.integer ? /^-?\d+$/ : /^-?\d+(\.\d+)?$/;
  const least = type.min ?? 1;
  if (
    parts.length < least ||
    parts.length > type.count ||
    !parts.every((part) => pattern.test(part))
  ) {
    const count = String(type.count);
    if (type.integer) {
      return t(
        "combo.problemWholeNumbers",
        "Write {{count}} whole number(s) at most, separated by commas.",
        { count },
      );
    }
    return t(
      "combo.problemNumbers",
      "Write {{count}} number(s) at most, separated by commas.",
      { count },
    );
  }
  return null;
}
