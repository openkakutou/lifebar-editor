// The control of each kind of value of a key (see `key-schema.ts`): numbers, a
// switch, a choice, a text, a font with its bank, alignment and colour, an
// animation number whose action is looked for, a sprite with its picture. A
// control shows one value of the file and, when it changes, asks `commit` to
// write the whole value back with only the changed part replaced (see
// `value-form.ts`: the author's spaces, commas and the other numbers stay).
import { t } from "../i18n/i18n.ts";
import type { LifebarEntry } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import { fontNumberOf } from "./font-catalog.ts";
import type { FontPicker } from "./font-picker.ts";
import type { Control } from "./key-schema.ts";
import type { SpritePicker } from "./sprite-picker.ts";
import {
  findSprite,
  formatSpriteReference,
  resolveSpriteReference,
} from "./sprite-reference.ts";
import { hexOfRgb, readTokens, rgbOfHex, setToken } from "./value-form.ts";

export interface FontChoice {
  number: number;
  file: string;
}

export interface ControlContext {
  entry: LifebarEntry;
  /** The field's name in words, which a pair of boxes draws and names its group by. */
  label: string;
  control: Control;
  /** Writes a new value of the entry. */
  commit(value: string): void;
  spriteGroups: SpriteGroup[] | null;
  spritePicker?: SpritePicker;
  /** Chooses a font of the lifebar by its sample; without one the font field has no such button. */
  fontPicker?: FontPicker;
  /** The fonts of `[Files]`. */
  fonts: readonly FontChoice[];
  /** The numbers of the lifebar's own `[Begin Action N]` blocks. */
  animations: ReadonlySet<number>;
  /** Makes the action of that number, which the file lacks; without it the field only says it is missing. */
  onMakeAction?(number: number): void;
}

function changeValue(event: Event): string {
  return String((event as CustomEvent<{ value: string }>).detail.value);
}

function textInput(label: string, value: string): HTMLElement {
  const input = document.createElement("wuik-text-input");
  input.setAttribute("label", label);
  input.setAttribute("value", value);
  return input;
}

function numberLabel(name: string): string {
  return t(`schema.number.${name}`, name);
}

/** Two numbers (a position, a scale, a range) as the kit's pair: one name, two short boxes. */
function pairControl(
  context: ControlContext,
  names: readonly string[],
  label: string,
  fill: string,
): HTMLElement {
  const { entry } = context;
  const pair = document.createElement("wuik-field-pair");
  pair.setAttribute("label", label);
  pair.setAttribute("first-label", numberLabel(names[0] ?? "value"));
  pair.setAttribute("second-label", numberLabel(names[1] ?? "value"));
  const show = (): void => {
    const tokens = readTokens(entry.value);
    pair.setAttribute("first", tokens[0] ?? "");
    pair.setAttribute("second", tokens[1] ?? "");
  };
  show();
  pair.addEventListener("wuik-change", (event) => {
    const given = (event as CustomEvent<{ first: string; second: string }>)
      .detail;
    let next = entry.value;
    [given.first, given.second].forEach((text, index) => {
      const current = readTokens(next)[index] ?? "";
      const typed = text.trim();
      if (typed !== "" && typed !== current) {
        next = setToken(next, index, typed, fill);
      }
    });
    if (next === entry.value) {
      show();
      return;
    }
    context.commit(next);
  });
  return pair;
}

/** Numbers, one box each (a window is four boxes), writing back only the number changed; two numbers are a pair. */
function numbersControl(
  context: ControlContext,
  count: number,
  names: readonly string[],
  fill = "0",
): HTMLElement {
  if (count === 2) return pairControl(context, names, context.label, fill);
  const wrap = document.createElement("div");
  wrap.className = "field__numbers";
  wrap.style.setProperty("--field-columns", String(Math.min(count, 4)));
  const { entry } = context;
  for (let index = 0; index < count; index += 1) {
    const tokens = readTokens(entry.value);
    const input = textInput(
      numberLabel(names[index] ?? "value"),
      tokens[index] ?? "",
    );
    input.dataset.number = String(index);
    input.addEventListener("wuik-change", (event) => {
      const text = changeValue(event).trim();
      const current = readTokens(entry.value)[index] ?? "";
      if (text === current || text === "") {
        input.setAttribute("value", current);
        return;
      }
      context.commit(setToken(entry.value, index, text, fill));
    });
    wrap.appendChild(input);
  }
  return wrap;
}

function flagControl(context: ControlContext): HTMLElement {
  const { entry } = context;
  const field = document.createElement("wuik-switch");
  field.setAttribute("label", t("fields.on", "On"));
  if (entry.value.trim() !== "0" && entry.value.trim() !== "") {
    field.setAttribute("checked", "");
  }
  field.addEventListener("wuik-change", (event) => {
    const checked = Boolean(
      (event as CustomEvent<{ checked: boolean }>).detail.checked,
    );
    const next = checked ? "1" : "0";
    if (next !== entry.value.trim()) context.commit(next);
  });
  return field;
}

function choice(
  options: { value: string; text: string }[],
  value: string,
  label: string,
  onChange: (value: string) => void,
): HTMLElement {
  const select = document.createElement("wuik-select");
  select.setAttribute("label", label);
  for (const option of options) {
    const child = document.createElement("option");
    child.value = option.value;
    child.textContent = option.text;
    select.appendChild(child);
  }
  select.setAttribute("value", value);
  select.addEventListener("wuik-change", (event) =>
    onChange(changeValue(event)),
  );
  return select;
}

function signControl(context: ControlContext): HTMLElement {
  const { entry } = context;
  return choice(
    [
      { value: "1", text: t("fields.signNormal", "1, as drawn") },
      { value: "-1", text: t("fields.signMirrored", "-1, mirrored") },
    ],
    entry.value.trim(),
    t("fields.sign", "Direction"),
    (value) => {
      if (value !== entry.value.trim()) context.commit(value);
    },
  );
}

function textControl(context: ControlContext): HTMLElement {
  const input = textInput(t("fields.text", "Value"), context.entry.value);
  input.addEventListener("wuik-change", (event) => {
    const next = changeValue(event).trim();
    if (next !== context.entry.value) context.commit(next);
  });
  return input;
}

/** The action number, and whether the lifebar holds a `[Begin Action N]` of that number. */
function animControl(context: ControlContext): HTMLElement {
  const { entry } = context;
  const wrap = document.createElement("div");
  wrap.className = "field__anim";
  const input = textInput(numberLabel("value"), entry.value);
  const status = document.createElement("p");
  status.className = "field__anim-status";
  const make = document.createElement("wuik-button");
  make.setAttribute("variant", "secondary");
  make.dataset.action = "make-action";
  make.textContent = t("animation.open", "Make this action…");
  make.hidden = true;
  make.addEventListener("click", () => {
    const number = Number(entry.value.trim());
    if (Number.isInteger(number)) context.onMakeAction?.(number);
  });
  const show = (): void => {
    const number = Number(entry.value.trim());
    make.hidden = true;
    if (!Number.isInteger(number)) {
      status.textContent = "";
    } else if (context.animations.has(number)) {
      status.textContent = t(
        "fields.animFound",
        "Action {{n}} is in this file.",
        { n: String(number) },
      );
      status.dataset.state = "found";
    } else {
      status.textContent = t(
        "fields.animMissing",
        "Action {{n}} is not in this file: nothing is drawn.",
        { n: String(number) },
      );
      status.dataset.state = "missing";
      make.hidden = context.onMakeAction === undefined;
    }
  };
  show();
  input.addEventListener("wuik-change", (event) => {
    const next = changeValue(event).trim();
    if (next === entry.value || next === "") return;
    context.commit(next);
    show();
  });
  wrap.append(input, status, make);
  return wrap;
}

const ALIGNMENTS = ["1", "0", "-1"];

/** A font: the lifebar's own, its bank, its alignment, its colour and its transparency. */
function fontControl(context: ControlContext): HTMLElement {
  const { entry } = context;
  const wrap = document.createElement("div");
  wrap.className = "field__font";
  const tokens = readTokens(entry.value);
  const number = tokens[0] ?? "";
  const options = context.fonts.map((font) => ({
    value: String(font.number),
    text: t("fields.fontOption", "{{n}}: {{file}}", {
      n: String(font.number),
      file: font.file,
    }),
  }));
  if (!options.some((option) => option.value === number)) {
    options.unshift({
      value: number,
      text: t("fields.fontMissing", "{{n}}: not in [Files]", { n: number }),
    });
  }
  const write = (index: number, text: string): void => {
    context.commit(setToken(entry.value, index, text, "0"));
  };
  wrap.appendChild(
    choice(options, number, t("fields.font", "Font"), (value) => {
      if (value !== number) write(0, value);
    }),
  );
  if (context.fontPicker !== undefined) {
    const picker = context.fontPicker;
    const sample = document.createElement("wuik-button");
    sample.setAttribute("variant", "secondary");
    sample.dataset.action = "choose-font";
    sample.textContent = t("fonts.chooseFromSamples", "See the fonts…");
    sample.addEventListener("click", () => {
      const current = fontNumberOf(entry.value);
      picker.open({
        key: entry.key,
        current,
        onPick: (font) => {
          if (String(font) !== (readTokens(entry.value)[0] ?? "")) {
            write(0, String(font));
          }
        },
      });
    });
    wrap.appendChild(sample);
  }
  const bank = textInput(t("fields.fontBank", "Bank"), tokens[1] ?? "");
  bank.addEventListener("wuik-change", (event) => {
    const text = changeValue(event).trim();
    if (text !== "" && text !== (readTokens(entry.value)[1] ?? "")) {
      write(1, text);
    }
  });
  wrap.appendChild(bank);
  const align = (tokens[2] ?? "").trim();
  wrap.appendChild(
    choice(
      [
        { value: "1", text: t("fields.alignLeft", "Left") },
        { value: "0", text: t("fields.alignCentre", "Centre") },
        { value: "-1", text: t("fields.alignRight", "Right") },
      ],
      ALIGNMENTS.includes(align) ? align : "",
      t("fields.fontAlign", "Alignment"),
      (value) => {
        if (value !== align) write(2, value);
      },
    ),
  );
  const colour = document.createElement("wuik-color-picker");
  colour.setAttribute("label", t("fields.fontColour", "Colour"));
  const rgb = [3, 4, 5].map((i) => Number(tokens[i] ?? "255"));
  colour.setAttribute(
    "value",
    hexOfRgb(
      Number.isFinite(rgb[0]) && rgb[0] >= 0 ? rgb[0] : 255,
      Number.isFinite(rgb[1]) && rgb[1] >= 0 ? rgb[1] : 255,
      Number.isFinite(rgb[2]) && rgb[2] >= 0 ? rgb[2] : 255,
    ),
  );
  colour.addEventListener("wuik-change", (event) => {
    const picked = rgbOfHex(changeValue(event));
    if (picked === null) return;
    let next = entry.value;
    picked.forEach((byte, i) => {
      next = setToken(next, 3 + i, String(byte), "0");
    });
    context.commit(next);
  });
  wrap.appendChild(colour);
  const alpha = textInput(t("fields.fontAlpha", "Opacity"), tokens[6] ?? "");
  alpha.addEventListener("wuik-change", (event) => {
    const text = changeValue(event).trim();
    if (text !== "" && text !== (readTokens(entry.value)[6] ?? "")) {
      write(6, text);
    }
  });
  wrap.appendChild(alpha);
  return wrap;
}

/** A sprite reference: the sprite's thumbnail, its number and size, and the button that opens the picker. */
function spriteControl(context: ControlContext): HTMLElement {
  const { entry, spriteGroups, spritePicker } = context;
  const field = document.createElement("div");
  field.className = "sprite-field";
  const row = document.createElement("div");
  row.className = "sprite-field__row";
  const thumbnail = document.createElement("canvas");
  thumbnail.className = "sprite-field__thumb";
  const value = document.createElement("span");
  value.className = "sprite-field__value";
  const choose = document.createElement("wuik-button");
  choose.setAttribute("variant", "secondary");
  choose.dataset.action = "choose-sprite";
  choose.textContent = t("picker.choose", "Choose…");
  choose.setAttribute(
    "aria-label",
    t("picker.chooseFor", "Choose a sprite for {{key}}", { key: entry.key }),
  );
  row.append(thumbnail, value, choose);
  field.appendChild(row);

  function current(): { group: number; image: number } | null {
    const status = resolveSpriteReference(entry.value, spriteGroups);
    if (status.kind !== "valid") return null;
    return { group: status.group, image: status.image };
  }

  function show(): void {
    const status = resolveSpriteReference(entry.value, spriteGroups);
    thumbnail.width = 0;
    if (status.kind === "valid") {
      const sprite = spriteGroups
        ? findSprite(spriteGroups, status.group, status.image)
        : null;
      field.setAttribute("value", `${status.group},${status.image}`);
      value.textContent = t(
        "elements.spriteOptionLabel",
        "{{group}}, {{image}} ({{width}}×{{height}})",
        {
          group: String(status.group),
          image: String(status.image),
          width: String(sprite?.width ?? 0),
          height: String(sprite?.height ?? 0),
        },
      );
      spritePicker?.drawThumbnail(thumbnail, status.group, status.image);
    } else {
      field.setAttribute("value", "");
      value.textContent = t("elements.noneOption", "— none —");
    }
  }
  show();

  choose.addEventListener("click", () => {
    spritePicker?.open({
      key: entry.key,
      current: current(),
      onPick: (picked) => {
        if (picked === null) {
          context.commit("");
        } else {
          context.commit(formatSpriteReference(picked.group, picked.image));
        }
        show();
      },
    });
  });
  return field;
}

/** The control for the value of a key, by kind. */
export function buildControl(context: ControlContext): HTMLElement {
  const { control } = context;
  switch (control.kind) {
    case "flag":
      return flagControl(context);
    case "sign":
      return signControl(context);
    case "text":
      return textControl(context);
    case "anim":
      return animControl(context);
    case "font":
      return fontControl(context);
    case "sprite":
      if (context.spriteGroups === null) {
        const locked = textInput(
          t("fields.text", "Value"),
          context.entry.value,
        );
        locked.setAttribute("disabled", "");
        locked.setAttribute(
          "hint",
          t(
            "fields.noSheetHint",
            "Load a sprite sheet to assign a sprite here.",
          ),
        );
        return locked;
      }
      return spriteControl(context);
    case "numbers":
      return numbersControl(context, control.count, control.names);
  }
}
