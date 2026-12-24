import { ownerOfKey } from "../elements/lifebar-elements.ts";
// The fields of the selected element: one control per entry of its section
// (only its own player's entries, for a half of a section the players share),
// each labelled with the entry's key, with what is wrong with it written next
// to it. A plain entry is a text field, committed trimmed (as Ikemen GO reads
// it: the library refuses a value that would not read back as written, see
// .vibe/decisions/014); a sprite reference is a choice among the loaded
// sheet's sprites. Edits mutate the given document in place and are reported
// to `onEntryChange`, which makes each its own undo step.
import { t } from "../i18n/i18n.ts";
import type { LifebarDocument, LifebarEntry } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import {
  type ComboKeyType,
  comboKeyType,
  comboValueProblem,
} from "./combo-keys.ts";
import { findEntryProblem } from "./export-validation.ts";
import type { SpritePicker } from "./sprite-picker.ts";
import {
  findSprite,
  formatSpriteReference,
  isSpriteReferenceKey,
  resolveSpriteReference,
} from "./sprite-reference.ts";

export interface FieldsPanelOptions {
  document: LifebarDocument;
  sectionIndex: number;
  /** The player whose half of a shared section is shown, `null` for every entry. */
  player: 1 | 2 | 3 | 4 | null;
  /** `null` while no sprite sheet is loaded. */
  spriteGroups: SpriteGroup[] | null;
  /** Chooses a sprite for a sprite field, with the sheet's pictures; without one a sprite field cannot be changed. */
  spritePicker?: SpritePicker;
  /** Called when a value is committed, with the value it held just before. */
  onEntryChange(
    sectionIndex: number,
    entryIndex: number,
    oldValue: string,
    newValue: string,
  ): void;
}

function isShown(key: string, player: FieldsPanelOptions["player"]): boolean {
  if (player === null) return true;
  const owner = ownerOfKey(key);
  if (owner === null) return true;
  return owner === player;
}

function valueOfChange(event: Event): string {
  return (event as CustomEvent<{ value: string }>).detail.value;
}

/** What each number of a combo's font is, in the order `text()` reads them (font, bank, alignment, red, green, blue, alpha). */
function comboHint(key: string): string | null {
  const lower = key.trim().toLowerCase();
  if (/(^|\.)(counter|text)\d*\.text$/.test(lower)) {
    return t(
      "combo.hintText",
      "%i is the hits, %d the damage, %p its share of the life; \\n starts a new line.",
    );
  }
  if (/(^|\.)(counter|text)\d*\.font$/.test(lower)) {
    return t(
      "combo.hintFont",
      "Font, bank, alignment, then red, green, blue and alpha.",
    );
  }
  return null;
}

/** The problem of a combo entry's value, or the usual one (a sprite, a `;`). */
function problemOf(
  entry: LifebarEntry,
  spriteGroups: SpriteGroup[] | null,
  type: ComboKeyType | null,
): string | null {
  const usual = findEntryProblem(entry, spriteGroups);
  if (usual !== null) return usual.message;
  if (type === null) return null;
  return comboValueProblem(type, entry.value);
}

function textField(
  entry: LifebarEntry,
  commit: (value: string) => void,
  spriteGroups: SpriteGroup[] | null,
  type: ComboKeyType | null = null,
): HTMLElement {
  const field = document.createElement("wuik-text-input");
  field.setAttribute("label", entry.key);
  field.setAttribute("value", entry.value);
  if (type !== null) {
    const hint = comboHint(entry.key);
    if (hint !== null) field.setAttribute("hint", hint);
  }
  const show = (): void => {
    const message = problemOf(entry, spriteGroups, type);
    if (message === null) {
      field.removeAttribute("error");
    } else {
      field.setAttribute("error", message);
    }
  };
  show();
  field.addEventListener("wuik-change", (event) => {
    const trimmed = valueOfChange(event).trim();
    if (trimmed === entry.value) return;
    commit(trimmed);
    show();
  });
  return field;
}

/** A combo's flag: a switch, written 1 or 0. */
function flagField(
  entry: LifebarEntry,
  commit: (value: string) => void,
): HTMLElement {
  const field = document.createElement("wuik-switch");
  field.setAttribute("label", entry.key);
  if (entry.value.trim() !== "0" && entry.value.trim() !== "") {
    field.setAttribute("checked", "");
  }
  field.addEventListener("wuik-change", (event) => {
    const checked = Boolean(
      (event as CustomEvent<{ checked: boolean }>).detail.checked,
    );
    const next = checked ? "1" : "0";
    if (next === entry.value) return;
    commit(next);
  });
  return field;
}

/** A combo's facing: 1 or -1. */
function signField(
  entry: LifebarEntry,
  commit: (value: string) => void,
): HTMLElement {
  const field = document.createElement("wuik-select");
  field.setAttribute("label", entry.key);
  for (const value of ["1", "-1"]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    field.appendChild(option);
  }
  field.setAttribute("value", entry.value.trim());
  field.addEventListener("wuik-change", (event) => {
    const next = valueOfChange(event);
    if (next === entry.value) return;
    commit(next);
  });
  return field;
}

function lockedSpriteField(entry: LifebarEntry): HTMLElement {
  const field = document.createElement("wuik-text-input");
  field.setAttribute("label", entry.key);
  field.setAttribute("value", entry.value);
  field.setAttribute("disabled", "");
  field.setAttribute(
    "hint",
    t("fields.noSheetHint", "Load a sprite sheet to assign a sprite here."),
  );
  return field;
}

/**
 * A sprite reference: the sprite's thumbnail, its number and size, and a button
 * that opens the picker (the sheet's sprites with their pictures, searchable).
 */
function spriteField(
  entry: LifebarEntry,
  spriteGroups: SpriteGroup[],
  commit: (value: string) => void,
  picker: SpritePicker | undefined,
): HTMLElement {
  const field = document.createElement("div");
  field.className = "sprite-field";
  field.setAttribute("label", entry.key);
  const name = document.createElement("span");
  name.className = "sprite-field__label";
  name.textContent = entry.key;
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
  const problem = document.createElement("p");
  problem.className = "sprite-field__error";
  problem.setAttribute("role", "alert");
  field.append(name, row, problem);

  function current(): { group: number; image: number } | null {
    const status = resolveSpriteReference(entry.value, spriteGroups);
    if (status.kind !== "valid") return null;
    return { group: status.group, image: status.image };
  }

  function show(): void {
    const status = resolveSpriteReference(entry.value, spriteGroups);
    thumbnail.width = 0;
    if (status.kind === "valid") {
      const sprite = findSprite(spriteGroups, status.group, status.image);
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
      picker?.drawThumbnail(thumbnail, status.group, status.image);
    } else {
      field.setAttribute("value", "");
      value.textContent = t("elements.noneOption", "— none —");
    }
    const message = findEntryProblem(entry, spriteGroups);
    if (message === null) {
      field.removeAttribute("error");
      problem.textContent = "";
    } else {
      field.setAttribute("error", message.message);
      problem.textContent = message.message;
    }
  }
  show();

  choose.addEventListener("click", () => {
    picker?.open({
      key: entry.key,
      current: current(),
      onPick: (choice) => {
        if (choice === null) {
          commit("");
        } else {
          commit(formatSpriteReference(choice.group, choice.image));
        }
        show();
      },
    });
  });
  return field;
}

/** Renders the fields of one element into `root`, replacing its previous content. */
export function renderFieldsPanel(
  root: HTMLElement,
  options: FieldsPanelOptions,
): void {
  root.replaceChildren();
  const section = options.document.sections[options.sectionIndex];
  if (section === undefined) return;

  const list = document.createElement("div");
  list.className = "fields-panel";

  const isCombo = section.name.trim().toLowerCase() === "combo";
  section.entries.forEach((entry, entryIndex) => {
    if (!isShown(entry.key, options.player)) return;

    const commit = (newValue: string): void => {
      const oldValue = entry.value;
      entry.value = newValue;
      options.onEntryChange(
        options.sectionIndex,
        entryIndex,
        oldValue,
        newValue,
      );
    };

    const isSprite =
      isSpriteReferenceKey(entry.key) && !/face\.spr$/i.test(entry.key.trim());
    let field: HTMLElement;
    const type = isCombo ? comboKeyType(entry.key) : null;
    if (type?.kind === "flag") {
      field = flagField(entry, commit);
    } else if (type?.kind === "sign") {
      field = signField(entry, commit);
    } else if (!isSprite) {
      field = textField(entry, commit, options.spriteGroups, type);
    } else if (options.spriteGroups === null) {
      field = lockedSpriteField(entry);
    } else {
      field = spriteField(
        entry,
        options.spriteGroups,
        commit,
        options.spritePicker,
      );
    }
    field.classList.add("fields-panel__field");
    list.appendChild(field);
  });

  if (list.children.length === 0) {
    const empty = document.createElement("p");
    empty.className = "fields-panel__empty";
    empty.textContent = t(
      "elements.noProperties",
      "This element has no properties.",
    );
    root.appendChild(empty);
    return;
  }
  root.appendChild(list);
}
