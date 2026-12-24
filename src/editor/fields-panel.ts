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
import { findEntryProblem } from "./export-validation.ts";
import {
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
  /** Called when a value is committed, with the value it held just before. */
  onEntryChange(
    sectionIndex: number,
    entryIndex: number,
    oldValue: string,
    newValue: string,
  ): void;
}

/** The placeholder option's value: never a real "group,image" pair. */
const UNSET_OPTION_VALUE = "";

function isShown(key: string, player: FieldsPanelOptions["player"]): boolean {
  if (player === null) return true;
  const owner = ownerOfKey(key);
  if (owner === null) return true;
  return owner === player;
}

function showProblem(
  field: HTMLElement,
  entry: LifebarEntry,
  spriteGroups: SpriteGroup[] | null,
): void {
  const problem = findEntryProblem(entry, spriteGroups);
  if (problem === null) {
    field.removeAttribute("error");
    return;
  }
  field.setAttribute("error", problem.message);
}

function valueOfChange(event: Event): string {
  return (event as CustomEvent<{ value: string }>).detail.value;
}

function textField(
  entry: LifebarEntry,
  commit: (value: string) => void,
  spriteGroups: SpriteGroup[] | null,
): HTMLElement {
  const field = document.createElement("wuik-text-input");
  field.setAttribute("label", entry.key);
  field.setAttribute("value", entry.value);
  showProblem(field, entry, spriteGroups);
  field.addEventListener("wuik-change", (event) => {
    const trimmed = valueOfChange(event).trim();
    if (trimmed === entry.value) return;
    commit(trimmed);
    showProblem(field, entry, spriteGroups);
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

function spriteField(
  entry: LifebarEntry,
  spriteGroups: SpriteGroup[],
  commit: (value: string) => void,
): HTMLElement {
  const status = resolveSpriteReference(entry.value, spriteGroups);
  const field = document.createElement("wuik-select");
  field.setAttribute("label", entry.key);

  const none = document.createElement("option");
  none.value = UNSET_OPTION_VALUE;
  none.textContent = t("elements.noneOption", "— none —");
  field.appendChild(none);
  for (const group of spriteGroups) {
    for (const sprite of group.sprites) {
      const option = document.createElement("option");
      option.value = `${sprite.group},${sprite.image}`;
      option.textContent = t(
        "elements.spriteOptionLabel",
        "{{group}}, {{image}} ({{width}}×{{height}})",
        {
          group: String(sprite.group),
          image: String(sprite.image),
          width: String(sprite.width),
          height: String(sprite.height),
        },
      );
      field.appendChild(option);
    }
  }

  // Set explicitly: an invalid reference shows the placeholder, never a real
  // sprite that merely happens to be first.
  if (status.kind === "valid") {
    field.setAttribute("value", `${status.group},${status.image}`);
  } else {
    field.setAttribute("value", UNSET_OPTION_VALUE);
  }
  showProblem(field, entry, spriteGroups);

  field.addEventListener("wuik-change", (event) => {
    const chosen = valueOfChange(event);
    if (chosen === UNSET_OPTION_VALUE) {
      commit("");
    } else {
      const [group, image] = chosen.split(",").map(Number);
      commit(formatSpriteReference(group, image));
    }
    showProblem(field, entry, spriteGroups);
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
    if (!isSprite) {
      field = textField(entry, commit, options.spriteGroups);
    } else if (options.spriteGroups === null) {
      field = lockedSpriteField(entry);
    } else {
      field = spriteField(entry, options.spriteGroups, commit);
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
