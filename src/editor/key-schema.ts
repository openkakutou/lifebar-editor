// What a key of a lifebar file is, in words: the part of the element it belongs
// to (its group), what it does (its name and a sentence), and the kind of value
// it takes (its control). Built from the keys the lifebar library reads
// (`../lifebar/parse.go`, v0.16.0): a key is read as an optional owner
// (`p1.`, `team2.`), the part it is about (`bg0`, `mid`, `front`, `counter`,
// `teammate.face`, `round1`, a variant by amount `front25`...) and the
// attribute of that part (`spr`, `offset`, `scale`, `palfx.add`, `shake.time`...),
// or as a whole key of its section (`pos`, `range.x`, `mid.delay`, `round.time`).
// A key it does not describe returns `null`: it stays editable under its own name.
//
// Labels are in the catalogs under `schema.*`; the catalogs are the one place
// the words live (English and French), this file holds only ids.
import { t } from "../i18n/i18n.ts";

export type Control =
  | {
      kind: "numbers";
      count: number;
      integer: boolean;
      /** How many the key takes at least (a font gives its number alone). */
      min?: number;
      /** What each number is, as catalog ids (`schema.number.<id>`). */
      names: string[];
    }
  | { kind: "flag" }
  | { kind: "sign" }
  | { kind: "text" }
  | { kind: "sprite" }
  | { kind: "anim" }
  | { kind: "font" };

export interface KeyInfo {
  /** `p1`, `team2`, a selector (`p*`), or `null` for a key both sides read. */
  owner: string | null;
  /** The group id: the part (`bg0`, `front25`, `counter.shake`) or `position`, `timing`, `behaviour`, `files`. */
  group: string;
  groupLabel: string;
  /** The attribute id (`offset`, `palfx.add`, `pos`...). */
  attr: string;
  attrLabel: string;
  /** What it does and its default in Ikemen GO, in a sentence. */
  help: string;
  control: Control;
  /** What a key added to a file starts with. */
  defaultValue: string;
  /** Where it sits in its group. */
  order: number;
}

const num = (
  count: number,
  integer: boolean,
  names: string[],
  min?: number,
): Control => ({
  kind: "numbers",
  count,
  integer,
  names,
  ...(min === undefined ? {} : { min }),
});

interface AttrDef {
  control: Control;
  defaultValue: string;
}

const XY = ["x", "y"];
const RGB = ["r", "g", "b"];

/** The attributes of an element (an animation or a sprite with a layout), a text, and a palette effect. */
const ATTRS: Record<string, AttrDef> = {
  spr: { control: { kind: "sprite" }, defaultValue: "0, 0" },
  anim: { control: { kind: "anim" }, defaultValue: "0" },
  offset: { control: num(2, false, XY), defaultValue: "0,0" },
  facing: { control: { kind: "sign" }, defaultValue: "1" },
  vfacing: { control: { kind: "sign" }, defaultValue: "1" },
  layerno: { control: num(1, true, ["layer"]), defaultValue: "0" },
  scale: { control: num(2, false, XY), defaultValue: "1,1" },
  xshear: { control: num(1, false, ["shear"]), defaultValue: "0" },
  window: {
    control: num(4, true, ["x1", "y1", "x2", "y2"]),
    defaultValue: "0,0,320,240",
  },
  font: { control: { kind: "font" }, defaultValue: "1,0,0" },
  text: { control: { kind: "text" }, defaultValue: "" },
  snd: { control: num(2, true, ["group", "number"]), defaultValue: "-1,0" },
  displaytime: { control: num(1, true, ["time"]), defaultValue: "-2" },
  "palfx.time": { control: num(1, true, ["time"]), defaultValue: "-1" },
  "palfx.add": { control: num(3, true, RGB), defaultValue: "0,0,0" },
  "palfx.mul": { control: num(3, true, RGB), defaultValue: "256,256,256" },
  "palfx.sinadd": {
    control: num(4, true, ["r", "g", "b", "cycle"]),
    defaultValue: "0,0,0,0",
  },
  "palfx.sinmul": {
    control: num(4, true, ["r", "g", "b", "cycle"]),
    defaultValue: "0,0,0,0",
  },
  "palfx.sincolor": {
    control: num(2, true, ["amplitude", "cycle"]),
    defaultValue: "0,0",
  },
  "palfx.sinhue": {
    control: num(2, true, ["amplitude", "cycle"]),
    defaultValue: "0,0",
  },
  "palfx.invertall": { control: { kind: "flag" }, defaultValue: "0" },
  "palfx.invertblend": { control: num(1, true, ["blend"]), defaultValue: "0" },
  "palfx.color": { control: num(1, false, ["colour"]), defaultValue: "256" },
  "palfx.hue": { control: num(1, false, ["hue"]), defaultValue: "0" },
};

const ELEMENT_ATTRS = [
  "spr",
  "anim",
  "offset",
  "facing",
  "vfacing",
  "layerno",
  "scale",
  "xshear",
  "window",
];
const TEXT_ATTRS = [
  "font",
  "text",
  "offset",
  "facing",
  "vfacing",
  "layerno",
  "scale",
  "xshear",
  "window",
];
const PALFX_ATTRS = Object.keys(ATTRS).filter((id) => id.startsWith("palfx."));

/** The keys of one shake (the combo's counter and text), after `shake.`. */
const SHAKE_ATTRS: Record<string, AttrDef> = {
  time: { control: num(1, true, ["time"]), defaultValue: "0" },
  freq: { control: num(1, false, ["freq"]), defaultValue: "60" },
  phase: { control: num(1, false, ["phase"]), defaultValue: "0" },
  ampl: { control: num(1, false, ["ampl"]), defaultValue: "0" },
  scale: { control: num(1, false, ["scale"]), defaultValue: "1" },
  dir: { control: num(1, false, ["dir"]), defaultValue: "0" },
  diradd: { control: num(1, false, ["diradd"]), defaultValue: "0" },
  decay: { control: num(1, false, ["decay"]), defaultValue: "1" },
};

/** Whole keys of a section, with no part: where it sits, how it behaves, its times. */
interface ScalarDef extends AttrDef {
  group: string;
}

const scalar = (
  group: string,
  control: Control,
  defaultValue: string,
): ScalarDef => ({ group, control, defaultValue });
const flag = (group: string, defaultValue = "0"): ScalarDef =>
  scalar(group, { kind: "flag" }, defaultValue);
const whole = (group: string, defaultValue: string): ScalarDef =>
  scalar(group, num(1, true, ["time"]), defaultValue);
const real = (group: string, defaultValue: string): ScalarDef =>
  scalar(group, num(1, false, ["value"]), defaultValue);
const pair = (
  group: string,
  names: string[],
  defaultValue: string,
): ScalarDef => scalar(group, num(2, true, names), defaultValue);

const SCALARS: Record<string, ScalarDef> = {
  pos: pair("position", XY, "0,0"),
  "range.x": pair("position", ["from", "to"], "0,0"),
  "range.y": pair("position", ["from", "to"], "0,0"),
  "teammate.pos": pair("teammate", XY, "0,0"),
  "teammate.spacing": pair("teammate", XY, "0,0"),
  spacing: pair("position", XY, "0,0"),
  iconoffset: pair("position", XY, "0,0"),
  "start.x": real("position", "0"),
  displaytime: whole("timing", "90"),
  showspeed: real("timing", "8"),
  hidespeed: real("timing", "4"),
  max: whole("behaviour", "8"),
  autoalign: flag("behaviour", "1"),
  leaderontop: flag("behaviour"),
  levelbars: flag("behaviour"),
  scalefill: flag("behaviour"),
  "mid.shift": flag("trailing"),
  "mid.freeze": flag("trailing", "1"),
  "mid.delay": whole("trailing", "30"),
  "mid.mult": real("trailing", "1"),
  "mid.steps": real("trailing", "8"),
  "warn.range": pair("behaviour", ["from", "to"], "0,0"),
  "face.spr": scalar("face", num(2, true, ["group", "image"]), "9000, 0"),
  "teammate.face.spr": scalar(
    "teammate",
    num(2, true, ["group", "image"]),
    "9000, 0",
  ),
  "face.palshare": flag("face", "1"),
  "face.palfxshare": flag("face"),
  "face.darkenshare": flag("face"),
  "teammate.face.palshare": flag("teammate", "1"),
  "teammate.ko.hide": flag("teammate"),
  useiconupto: whole("behaviour", "4"),
  framespercount: whole("timing", "60"),
  "format.decimal.places": whole("format", "0"),
  "format.decimal.separator": scalar("format", { kind: "text" }, "."),
  "counter.format.rounding": whole("format", "1000"),
  "value.format.power.rounding": whole("format", "1"),
  "dko.showdraw": flag("behaviour"),
  "slow.speed": real("timing", "0.25"),
  "clutch.threshold": whole("behaviour", "10"),
  // [Round] times
  "start.waittime": whole("timing", "30"),
  "round.time": whole("timing", "0"),
  "round.sndtime": whole("timing", "0"),
  "fight.time": whole("timing", "0"),
  "fight.sndtime": whole("timing", "0"),
  "ctrl.time": whole("timing", "30"),
  "ko.time": whole("timing", "0"),
  "ko.sndtime": whole("timing", "0"),
  "dko.time": whole("timing", "0"),
  "dko.sndtime": whole("timing", "0"),
  "to.time": whole("timing", "0"),
  "to.sndtime": whole("timing", "0"),
  "win.time": whole("timing", "0"),
  "win.sndtime": whole("timing", "0"),
  "slow.time": whole("timing", "60"),
  "slow.fadetime": whole("timing", "45"),
  "over.hittime": whole("timing", "10"),
  "over.waittime": whole("timing", "45"),
  "over.wintime": whole("timing", "45"),
  "over.forcewintime": whole("timing", "900"),
  "over.time": whole("timing", "210"),
  "shutter.time": whole("timing", "15"),
  "callfight.time": whole("timing", "60"),
};

/** The keys of `[Files]` and `[Info]`, which belong to no element. */
const FILES: Record<string, ScalarDef> = {
  sff: scalar("files", { kind: "text" }, ""),
  snd: scalar("files", { kind: "text" }, ""),
  "fightfx.sff": scalar("files", { kind: "text" }, ""),
  "fightfx.air": scalar("files", { kind: "text" }, ""),
  "fightfx.snd": scalar("files", { kind: "text" }, ""),
  "common.snd": scalar("files", { kind: "text" }, ""),
  localcoord: pair("info", ["width", "height"], "320,240"),
  doubleres: flag("info"),
};

/** The parts a key can be about, with the kind of keys they take. */
const ELEMENT_PARTS = new Set([
  "bg",
  "bg0",
  "bg1",
  "bg2",
  "mid",
  "front",
  "top",
  "shift",
  "red",
  "warn",
  "ko",
  "teammate",
  "teammate.bg",
  "teammate.bg0",
  "teammate.bg1",
  "teammate.bg2",
  "teammate.top",
  "teammate.ko",
  "n",
  "s",
  "h",
  "c",
  "t",
  "throw",
  "suicide",
  "perfect",
  "clutch",
  "face",
  "teammate.face",
]);
const TEXT_PARTS = new Set([
  "value",
  "red.value",
  "counter",
  "text",
  "name",
  "teammate.name",
]);
/** An announcement is a text and an element together, with a sound and a time. */
const CALL_PART_LIST = [
  "round1",
  "round2",
  "round3",
  "round4",
  "round5",
  "round6",
  "round7",
  "round8",
  "round9",
  "round.default",
  "round.single",
  "round.final",
  "fight",
  "ko",
  "dko",
  "to",
  "draw",
  "win",
];
const CALL_PARTS = new Set(CALL_PART_LIST);
/** A layer of a call (`round.bg3`, `fight.top`): the elements drawn under (bg0 to bg31) and over it. */
const CALL_LAYER = /^(.+)\.(bg(?:[0-9]|[12][0-9]|3[01])|top)$/;
/** The parts that come in variants by an amount (`front25`, `red50`, `counter5`, `value1000`, `bg0max`). */
const VARIANT_BASES = new Set([
  "bg0",
  "bg1",
  "bg2",
  "front",
  "red",
  "counter",
  "value",
  "red.value",
  "text",
]);

const OWNER = /^(p(?:\*|[1-4])(?:\|p[1-4])*|team[12])\./;

/** The id of a section for the tables: its name without a team mode and without spaces, lower case. */
export function sectionId(name: string): string {
  return name
    .trim()
    .replace(/^(simul|turns|tag)(_[34]p)?\s+/i, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

interface PartRead {
  /** The part, variants included (`front25`). */
  part: string;
  base: string;
  /** What the amount of a variant is, `null` for a plain part. */
  amount: string | null;
  kind: "element" | "text" | "call";
  /** For a layer of a call: the call and the layer (`bg3`, `top`). */
  layer?: { call: string; layer: string };
}

/** `ko` is a part of the face in `[Face]` and a call in `[Round]`: the section tells. */
function readPart(part: string, section: string): PartRead | null {
  if (part === "") return null;
  const layered = part.match(CALL_LAYER);
  if (layered !== null && section === "round" && CALL_PARTS.has(layered[1])) {
    return {
      part,
      base: part,
      amount: null,
      kind: "element",
      layer: { call: layered[1], layer: layered[2] },
    };
  }
  if (section === "round" && CALL_PARTS.has(part)) {
    return { part, base: part, amount: null, kind: "call" };
  }
  if (ELEMENT_PARTS.has(part)) {
    return { part, base: part, amount: null, kind: "element" };
  }
  if (TEXT_PARTS.has(part)) {
    return { part, base: part, amount: null, kind: "text" };
  }
  if (CALL_PARTS.has(part)) {
    return { part, base: part, amount: null, kind: "call" };
  }
  const variant = part.match(/^(.+?)(-?\d+(?:\.\d+)?|max)$/);
  if (variant !== null && VARIANT_BASES.has(variant[1])) {
    const base = variant[1];
    let kind: PartRead["kind"] = "element";
    if (TEXT_PARTS.has(base)) kind = "text";
    return { part, base, amount: variant[2], kind };
  }
  return null;
}

/** A catalog key holds no dot (a dot nests): `palfx.add` is `palfx_add`. */
function catalogId(id: string): string {
  return id.replace(/\./g, "_");
}

function labelOfAttr(attr: string): string {
  return t(`schema.attr.${catalogId(attr)}`, attr);
}

function helpOf(attr: string): string {
  return t(`schema.help.${catalogId(attr)}`, "");
}

function labelOfGroup(info: PartRead | { id: string }): string {
  if ("part" in info && info.layer !== undefined) {
    const call = t(
      `schema.part.${catalogId(info.layer.call)}`,
      info.layer.call,
    );
    if (info.layer.layer === "top") {
      return t("schema.callTop", "{{call}}, over it", { call });
    }
    return t("schema.callBg", "{{call}}, background {{n}}", {
      call,
      n: info.layer.layer.slice(2),
    });
  }
  if ("part" in info) {
    const name = t(`schema.part.${catalogId(info.base)}`, info.base);
    if (info.amount === null) return name;
    if (info.amount === "max") {
      return t("schema.variantMax", "{{part}}, at the maximum", { part: name });
    }
    return t("schema.variant", "{{part}}, from {{n}}", {
      part: name,
      n: info.amount,
    });
  }
  return t(`schema.group.${catalogId(info.id)}`, info.id);
}

const GROUP_ORDER = [
  "info",
  "files",
  "position",
  "bg",
  "bg0",
  "bg1",
  "bg2",
  "mid",
  "trailing",
  "front",
  "top",
  "red",
  "shift",
  "warn",
  "value",
  "red.value",
  "counter",
  "counter.shake",
  "text",
  "text.shake",
  "name",
  "face",
  "ko",
  "teammate",
  "timing",
  "behaviour",
  "format",
];

/** Where a group sits among its sisters: the known ones in their order, a variant after its base, the rest by name. */
export function groupRank(group: string): number {
  const base = group.replace(/(-?\d+(?:\.\d+)?|max)$/, "");
  const index = GROUP_ORDER.indexOf(base === "" ? group : base);
  if (index >= 0) return index + (base === group ? 0 : 0.5);
  return GROUP_ORDER.length;
}

function attrOrder(attr: string, kind: "element" | "text" | "call"): number {
  const lists = [
    ...(kind === "text" ? TEXT_ATTRS : ELEMENT_ATTRS),
    ...(kind === "call" ? TEXT_ATTRS : []),
    "snd",
    "displaytime",
    ...PALFX_ATTRS,
  ];
  const index = lists.indexOf(attr);
  if (index >= 0) return index;
  return lists.length;
}

function infoOf(
  owner: string | null,
  group: string,
  groupLabel: string,
  attr: string,
  def: AttrDef,
  order: number,
): KeyInfo {
  return {
    owner,
    group,
    groupLabel,
    attr,
    attrLabel: labelOfAttr(attr),
    help: helpOf(attr),
    control: def.control,
    defaultValue: def.defaultValue,
    order,
  };
}

/** What `key` of the section named `sectionName` is, or `null` when the library does not read it. */
export function describeKey(sectionName: string, key: string): KeyInfo | null {
  const lower = key.trim().toLowerCase();
  const section = sectionId(sectionName);
  const ownerMatch = lower.match(OWNER);
  let owner: string | null = null;
  let rest = lower;
  if (ownerMatch !== null) {
    owner = ownerMatch[1];
    rest = lower.slice(ownerMatch[0].length);
  }

  const files = FILES[rest];
  if (files !== undefined && (section === "files" || section === "info")) {
    return infoOf(
      owner,
      files.group,
      labelOfGroup({ id: files.group }),
      rest,
      files,
      0,
    );
  }
  if (section === "files" && /^(font\d+|fx[1-3])$/.test(rest)) {
    return infoOf(
      owner,
      "files",
      labelOfGroup({ id: "files" }),
      rest.startsWith("font") ? "fontN" : "fxN",
      { control: { kind: "text" }, defaultValue: "" },
      1,
    );
  }

  const whole = SCALARS[rest];
  if (whole !== undefined) {
    return infoOf(
      owner,
      whole.group,
      labelOfGroup({ id: whole.group }),
      rest,
      whole,
      0,
    );
  }

  // The shakes of the combo: the old keys, then `shake.*`.
  const oldShake = rest.match(/^counter\.(shake|time|mult)$/);
  if (oldShake !== null) {
    const attr = `old.${oldShake[1]}`;
    const def: AttrDef =
      oldShake[1] === "shake"
        ? { control: { kind: "flag" }, defaultValue: "0" }
        : {
            control: num(1, oldShake[1] === "time", [oldShake[1]]),
            defaultValue: oldShake[1] === "time" ? "8" : "0",
          };
    return infoOf(
      owner,
      "counter.shake",
      labelOfGroup({ id: "counter.shake" }),
      attr,
      def,
      0,
    );
  }
  const shake = rest.match(/^(counter|text)\.shake\.(\w+)$/);
  if (shake !== null && shake[2] in SHAKE_ATTRS) {
    const group = `${shake[1]}.shake`;
    return infoOf(
      owner,
      group,
      labelOfGroup({ id: group }),
      `shake.${shake[2]}`,
      SHAKE_ATTRS[shake[2]],
      1 + Object.keys(SHAKE_ATTRS).indexOf(shake[2]),
    );
  }

  const palfx = rest.match(/^(.*?)\.?palfx\.(\w+)$/);
  let partPath = rest;
  let attr: string | null = null;
  if (palfx !== null && `palfx.${palfx[2]}` in ATTRS) {
    partPath = palfx[1];
    attr = `palfx.${palfx[2]}`;
  } else {
    const plain = rest.match(
      /^(.*?)\.?(spr|anim|offset|facing|vfacing|layerno|scale|xshear|window|font|text|snd|displaytime)$/,
    );
    if (plain !== null) {
      partPath = plain[1];
      attr = plain[2];
    }
  }
  if (attr === null) return null;
  const part = readPart(partPath, section);
  if (part === null) return null;
  // An element or a text takes only its own attributes; a call takes both.
  const takesFont = part.kind !== "element";
  const takesElement = part.kind !== "text";
  if ((attr === "font" || attr === "text") && !takesFont) return null;
  if ((attr === "spr" || attr === "anim") && !takesElement) return null;
  if ((attr === "snd" || attr === "displaytime") && part.kind !== "call") {
    return null;
  }
  const def = ATTRS[attr];
  return infoOf(
    owner,
    part.part,
    labelOfGroup(part),
    attr,
    def,
    attrOrder(attr, part.kind),
  );
}

/** The attributes a key of this part could take, for the "Add…" menu, with the key to write after the part. */
export function addableAttrs(
  group: string,
  section = "",
): { attr: string; suffix: string; defaultValue: string; control: Control }[] {
  const part = readPart(group, sectionId(section));
  const out: {
    attr: string;
    suffix: string;
    defaultValue: string;
    control: Control;
  }[] = [];
  const push = (attr: string, suffix: string, def: AttrDef): void => {
    out.push({
      attr,
      suffix,
      defaultValue: def.defaultValue,
      control: def.control,
    });
  };
  if (/^(counter|text)\.shake$/.test(group)) {
    for (const [name, def] of Object.entries(SHAKE_ATTRS)) {
      push(`shake.${name}`, `shake.${name}`, def);
    }
    return out;
  }
  if (part === null) return out;
  let attrs: string[];
  if (part.kind === "text") attrs = TEXT_ATTRS;
  else if (part.kind === "call")
    attrs = [...TEXT_ATTRS, "spr", "anim", "snd", "displaytime"];
  else attrs = ELEMENT_ATTRS;
  for (const attr of [...attrs, ...PALFX_ATTRS]) {
    push(attr, attr, ATTRS[attr]);
  }
  return out;
}

/** The whole keys (no part) of a group a section can take, for the "Add…" menu. */
export function addableScalars(
  section: string,
  group: string,
): { key: string; defaultValue: string; control: Control }[] {
  const id = sectionId(section);
  const out: { key: string; defaultValue: string; control: Control }[] = [];
  const table: Record<string, ScalarDef> = { ...SCALARS };
  for (const [key, def] of Object.entries(table)) {
    if (def.group !== group) continue;
    if (!scalarBelongsTo(id, key)) continue;
    out.push({ key, defaultValue: def.defaultValue, control: def.control });
  }
  return out;
}

/** Which sections read which whole keys (`pos` is read by nearly every one). */
const SCALAR_SECTIONS: Record<string, string[]> = {
  lifebar: [
    "pos",
    "range.x",
    "range.y",
    "leaderontop",
    "mid.shift",
    "mid.freeze",
    "mid.delay",
    "mid.mult",
    "mid.steps",
    "warn.range",
    "scalefill",
  ],
  powerbar: [
    "pos",
    "range.x",
    "range.y",
    "leaderontop",
    "levelbars",
    "scalefill",
    "counter.format.rounding",
    "value.format.power.rounding",
  ],
  guardbar: ["pos", "range.x", "range.y", "leaderontop"],
  stunbar: ["pos", "range.x", "range.y", "leaderontop"],
  face: [
    "pos",
    "teammate.pos",
    "teammate.spacing",
    "face.spr",
    "teammate.face.spr",
    "face.palshare",
    "face.palfxshare",
    "face.darkenshare",
    "teammate.face.palshare",
    "teammate.ko.hide",
    "leaderontop",
  ],
  name: [
    "pos",
    "teammate.pos",
    "teammate.spacing",
    "teammate.ko.hide",
    "leaderontop",
  ],
  winicon: ["pos", "iconoffset", "useiconupto"],
  time: ["pos", "framespercount"],
  combo: [
    "pos",
    "start.x",
    "displaytime",
    "showspeed",
    "hidespeed",
    "autoalign",
    "format.decimal.places",
    "format.decimal.separator",
  ],
  action: [
    "pos",
    "spacing",
    "start.x",
    "displaytime",
    "showspeed",
    "hidespeed",
    "max",
  ],
  round: [
    "pos",
    "start.waittime",
    "round.time",
    "round.sndtime",
    "fight.time",
    "fight.sndtime",
    "ctrl.time",
    "ko.time",
    "ko.sndtime",
    "dko.time",
    "dko.sndtime",
    "dko.showdraw",
    "to.time",
    "to.sndtime",
    "win.time",
    "win.sndtime",
    "slow.time",
    "slow.fadetime",
    "slow.speed",
    "over.hittime",
    "over.waittime",
    "over.wintime",
    "over.forcewintime",
    "over.time",
    "shutter.time",
    "callfight.time",
    "clutch.threshold",
  ],
};

function scalarBelongsTo(section: string, key: string): boolean {
  return SCALAR_SECTIONS[section]?.includes(key) ?? false;
}

/** Every id the schema names, so the catalogs can be checked to hold a word for each (`schema.part.*`, `schema.attr.*`, `schema.group.*`, `schema.number.*`). */
export function schemaIds(): {
  parts: string[];
  attrs: string[];
  groups: string[];
  numbers: string[];
} {
  const attrs = new Set<string>([
    ...Object.keys(ATTRS),
    ...Object.keys(SHAKE_ATTRS).map((name) => `shake.${name}`),
    "old.shake",
    "old.time",
    "old.mult",
    "fontN",
    "fxN",
    ...Object.keys(SCALARS),
    ...Object.keys(FILES),
  ]);
  const groups = new Set<string>([
    "other",
    "counter.shake",
    "text.shake",
    ...Object.values(SCALARS).map((def) => def.group),
    ...Object.values(FILES).map((def) => def.group),
  ]);
  const numbers = new Set<string>();
  const controls = [
    ...Object.values(ATTRS),
    ...Object.values(SHAKE_ATTRS),
    ...Object.values(SCALARS),
    ...Object.values(FILES),
  ].map((def) => def.control);
  for (const control of controls) {
    if (control.kind === "numbers") {
      for (const name of control.names) numbers.add(name);
    }
  }
  numbers.add("mult");
  numbers.add("shake");
  numbers.add("time");
  return {
    parts: [...ELEMENT_PARTS, ...TEXT_PARTS, ...CALL_PART_LIST],
    attrs: [...attrs],
    groups: [...groups],
    numbers: [...numbers],
  };
}

/** What is wrong with `value` for a key of this control, in words; `null` when the library reads it. */
export function valueProblem(control: Control, value: string): string | null {
  const text = value.trim();
  if (control.kind === "text" || control.kind === "sprite") return null;
  if (control.kind === "flag") {
    if (/^[01]$/.test(text)) return null;
    return t("value.problemFlag", "Write 0 or 1.");
  }
  if (control.kind === "sign") {
    if (text === "1" || text === "-1") return null;
    return t("value.problemSign", "Write 1 or -1.");
  }
  const count =
    control.kind === "numbers"
      ? control.count
      : control.kind === "font"
        ? 7
        : 1;
  const integer = control.kind === "numbers" ? control.integer : true;
  const least = control.kind === "numbers" ? (control.min ?? 1) : 1;
  const parts = text.split(",").map((part) => part.trim());
  const pattern = integer ? /^-?\d+$/ : /^-?\d+(\.\d+)?$/;
  if (
    parts.length < least ||
    parts.length > count ||
    !parts.every((part) => pattern.test(part))
  ) {
    if (integer) {
      return t(
        "value.problemWholeNumbers",
        "Write {{count}} whole number(s) at most, separated by commas.",
        { count: String(count) },
      );
    }
    return t(
      "value.problemNumbers",
      "Write {{count}} number(s) at most, separated by commas.",
      { count: String(count) },
    );
  }
  return null;
}

/** The scalar keys the library reads with no owner in front (`mid.delay`, `format.decimal.places`, the times of `[Round]`). */
export function isSharedKey(section: string, key: string): boolean {
  const id = sectionId(section);
  const lower = key.trim().toLowerCase();
  if (lower === "pos") return id === "time" || id === "round";
  if (id === "round") return true;
  return SHARED_KEYS.has(lower);
}

const SHARED_KEYS = new Set([
  "mid.shift",
  "mid.freeze",
  "mid.delay",
  "mid.mult",
  "mid.steps",
  "leaderontop",
  "useiconupto",
  "framespercount",
  "format.decimal.places",
  "format.decimal.separator",
  "localcoord",
  "doubleres",
]);

/** A part of an element a person can add: the key that makes it exist (the first key of the part) and its value to start from. */
export interface AddablePart {
  key: string;
  value: string;
  /** Whether the key takes the player's or the team's prefix (`p1.`, `team1.`). */
  owned: boolean;
}

const BAR_PARTS = ["bg0", "bg1", "bg2", "mid", "front", "top"];
const sprite = (part: string): AddablePart => ({
  key: `${part}.spr`,
  value: "",
  owned: true,
});
const font = (part: string): AddablePart => ({
  key: `${part}.font`,
  value: "1,0,1",
  owned: true,
});
const call = (part: string): AddablePart => ({
  key: `${part}.spr`,
  value: "",
  owned: false,
});

const PARTS: Record<string, AddablePart[]> = {
  lifebar: BAR_PARTS.map(sprite),
  powerbar: [...BAR_PARTS.map(sprite), font("counter"), font("value")],
  guardbar: BAR_PARTS.map(sprite),
  stunbar: BAR_PARTS.map(sprite),
  face: [sprite("face"), sprite("bg"), sprite("ko")],
  name: [font("name"), sprite("bg")],
  winicon: ["n", "s", "h", "c", "t", "throw", "suicide"].map(sprite),
  time: [
    { key: "counter.font", value: "1,0,0", owned: false },
    { key: "bg.spr", value: "", owned: false },
    { key: "top.spr", value: "", owned: false },
  ],
  combo: [
    { key: "counter.font", value: "1,0,1", owned: true },
    { key: "text.font", value: "1,0,1", owned: true },
    { key: "bg0.spr", value: "", owned: true },
  ],
  round: [
    "fight",
    "round.default",
    "round.single",
    "round.final",
    "ko",
    "dko",
    "to",
    "draw",
  ].map(call),
};

/** The parts an element of this section can have, each with the key that creates it. */
export function addableParts(section: string): AddablePart[] {
  return PARTS[sectionId(section)] ?? [];
}
