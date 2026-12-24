// The fields of the selected element, in words. Its keys are grouped by the
// part of the element they are about (position, background, trailing bar,
// front, text, shakes, timing...), the groups folded but the first; each field
// is named (what it does) with its key under it (creators search by it) and a
// sentence of what it does and its default in Ikemen GO; the control fits the
// kind of value (see `field-controls.ts`). What the library reads is described
// by `key-schema.ts`; a key it does not know stays editable under its own name.
// A key the file lacks can be added ("Add…" on a group) and a line removed, as
// steps of the undo history. Edits mutate the given document in place and are
// reported to `onEntryChange`.
import { ownerOfKey } from "../elements/lifebar-elements.ts";
import { t } from "../i18n/i18n.ts";
import type { LifebarDocument, LifebarEntry } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import { insertionIndex } from "./entry-structure.ts";
import { findEntryProblem } from "./export-validation.ts";
import { type FontChoice, buildControl } from "./field-controls.ts";
import type { FontPicker } from "./font-picker.ts";
import {
  type KeyInfo,
  addableAttrs,
  addableParts,
  addableScalars,
  describeKey,
  groupRank,
  isSharedKey,
  valueProblem,
} from "./key-schema.ts";
import type { SpritePicker } from "./sprite-picker.ts";

/** What stays between two renderings of the panel: the groups the person opened. `null` opens the first. */
export interface FieldsPanelView {
  opened: Set<string> | null;
}

export interface FieldsPanelOptions {
  document: LifebarDocument;
  sectionIndex: number;
  /** The player (or team) whose half of a shared section is shown, `null` for every entry. */
  player: 1 | 2 | 3 | 4 | null;
  /** Whether that half is a team's (`team1.`) rather than a player's (`p1.`). */
  team?: boolean;
  /** `null` while no sprite sheet is loaded. */
  spriteGroups: SpriteGroup[] | null;
  /** Chooses a sprite for a sprite field, with the sheet's pictures; without one a sprite field cannot be changed. */
  spritePicker?: SpritePicker;
  /** Chooses a font of the lifebar by its sample; a font field then has a button for it. */
  fontPicker?: FontPicker;
  view?: FieldsPanelView;
  /** Called when a value is committed, with the value it held just before. */
  onEntryChange(
    sectionIndex: number,
    entryIndex: number,
    oldValue: string,
    newValue: string,
  ): void;
  /** Writes a line the file lacked at this index of the section's entries, after its neighbours. */
  onAddEntry?(
    sectionIndex: number,
    at: number,
    key: string,
    value: string,
  ): void;
  /** Takes a line out of the section. */
  onRemoveEntry?(sectionIndex: number, entryIndex: number): void;
  /** Gives player 2 the keys player 1 has and it lacks (`missing` of them); the action shows while there are some. */
  copyToPlayerTwo?: { missing: number; run(): void };
  /** Makes the action of that number for an `anim` key whose action the file lacks. */
  onMakeAction?(number: number): void;
}

const OTHER_GROUP = "other";

function isShown(key: string, player: FieldsPanelOptions["player"]): boolean {
  if (player === null) return true;
  const owner = ownerOfKey(key);
  if (owner === null) return true;
  return owner === player;
}

/** The fonts the lifebar's `[Files]` names (`font1 = font/num.fnt`). */
function fontsOf(document: LifebarDocument): FontChoice[] {
  const files = document.sections.find(
    (section) => section.name.trim().toLowerCase() === "files",
  );
  const fonts: FontChoice[] = [];
  for (const entry of files?.entries ?? []) {
    const match = entry.key
      .trim()
      .toLowerCase()
      .match(/^font(\d+)$/);
    if (match !== null) {
      fonts.push({ number: Number(match[1]), file: entry.value.trim() });
    }
  }
  return fonts.sort((a, b) => a.number - b.number);
}

/** The numbers of the lifebar's own `[Begin Action N]` blocks. */
function animationsOf(document: LifebarDocument): Set<number> {
  const found = new Set<number>();
  for (const section of document.sections) {
    const match = section.name.trim().match(/^begin action\s+(-?\d+)/i);
    if (match !== null) found.add(Number(match[1]));
  }
  return found;
}

/** What the text of a combo takes, in a sentence under its field. */
function textHint(section: string, info: KeyInfo | null): string | null {
  if (info === null || section.trim().toLowerCase() !== "combo") return null;
  if (info.attr !== "text") return null;
  return t(
    "value.hintText",
    "%i is the hits, %d the damage, %p its share of the life; \\n starts a new line.",
  );
}

interface Row {
  entry: LifebarEntry;
  entryIndex: number;
  info: KeyInfo | null;
}

function groupOf(row: Row): string {
  return row.info?.group ?? OTHER_GROUP;
}

function problemOf(
  row: Row,
  spriteGroups: SpriteGroup[] | null,
): string | null {
  const usual = findEntryProblem(row.entry, spriteGroups);
  if (usual !== null) return usual.message;
  if (row.info === null) return null;
  return valueProblem(row.info.control, row.entry.value);
}

/** Renders the fields of one element into `root`, replacing its previous content. */
export function renderFieldsPanel(
  root: HTMLElement,
  options: FieldsPanelOptions,
): void {
  root.replaceChildren();
  const section = options.document.sections[options.sectionIndex];
  if (section === undefined) return;
  const fonts = fontsOf(options.document);
  const animations = animationsOf(options.document);

  const rows: Row[] = [];
  section.entries.forEach((entry, entryIndex) => {
    if (!isShown(entry.key, options.player)) return;
    rows.push({
      entry,
      entryIndex,
      info: describeKey(section.name, entry.key),
    });
  });

  if (rows.length === 0) {
    const empty = document.createElement("wuik-empty-state");
    empty.className = "fields-panel__empty";
    empty.setAttribute(
      "heading",
      t("elements.noPropertiesHeading", "No properties"),
    );
    empty.textContent = t(
      "elements.noProperties",
      "This element has no properties.",
    );
    root.appendChild(empty);
    return;
  }

  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const id = groupOf(row);
    groups.set(id, [...(groups.get(id) ?? []), row]);
  }
  const ordered = [...groups.keys()].sort((a, b) => {
    const rank = groupRank(a) - groupRank(b);
    if (rank !== 0) return rank;
    return a.localeCompare(b, "en", { numeric: true });
  });
  const view = options.view ?? { opened: null };
  if (view.opened === null) view.opened = new Set([ordered[0]]);
  const opened = view.opened;

  const list = document.createElement("div");
  list.className = "fields-panel";

  for (const id of ordered) {
    const members = (groups.get(id) ?? []).sort(
      (a, b) =>
        (a.info?.order ?? 0) - (b.info?.order ?? 0) ||
        a.entryIndex - b.entryIndex,
    );
    const label =
      members[0].info?.groupLabel ?? t("schema.group.other", "Other keys");
    const wrap = document.createElement("section");
    wrap.className = "fields-panel__group";
    wrap.dataset.group = id;
    const heading = document.createElement("wuik-list-row");
    heading.className = "fields-panel__heading";
    heading.setAttribute("expandable", "");
    heading.setAttribute("heading-level", "3");
    heading.dataset.typeahead = label;
    heading.textContent = label;
    const count = document.createElement("wuik-tag");
    count.slot = "end";
    count.textContent = String(members.length);
    heading.appendChild(count);
    const body = document.createElement("div");
    body.className = "fields-panel__body";
    const isOpen = opened.has(id);
    heading.toggleAttribute("expanded", isOpen);
    body.hidden = !isOpen;
    heading.addEventListener("wuik-toggle", (event) => {
      const expanded = (event as CustomEvent<{ expanded: boolean }>).detail
        .expanded;
      body.hidden = !expanded;
      if (expanded) {
        opened.add(id);
      } else {
        opened.delete(id);
      }
    });

    for (const row of members) {
      body.appendChild(fieldOf(row));
    }
    const adder = addMenu(id, members);
    if (adder !== null) body.appendChild(adder);
    wrap.append(heading, body);
    list.appendChild(wrap);
  }
  const partChoice = addPartMenu();
  if (partChoice !== null) list.appendChild(partChoice);
  const twin = options.copyToPlayerTwo;
  if (twin !== undefined && twin.missing > 0) {
    const button = document.createElement("wuik-button");
    button.setAttribute("variant", "secondary");
    button.dataset.action = "copy-player-two";
    button.textContent = t("fields.copyPlayerTwo", "Do the same for player 2");
    button.addEventListener("click", () => twin.run());
    list.appendChild(button);
  }
  root.appendChild(list);

  /** "Add a part…": the parts of the element it lacks, each added by the key that creates it. */
  function addPartMenu(): HTMLElement | null {
    if (options.onAddEntry === undefined) return null;
    const owner = defaultOwner();
    const have = new Set(rows.map((row) => row.entry.key.trim().toLowerCase()));
    const candidates: { key: string; text: string; value: string }[] = [];
    for (const part of addableParts(section.name)) {
      const key =
        part.owned && owner !== null ? `${owner}.${part.key}` : part.key;
      if (part.owned && owner === null) continue;
      if (have.has(key.toLowerCase())) continue;
      const info = describeKey(section.name, key);
      if (info === null) continue;
      // A part is present when any of its keys is: look at its group.
      if (
        rows.some(
          (row) =>
            row.info?.group === info.group && row.info?.owner === info.owner,
        )
      ) {
        continue;
      }
      candidates.push({ key, text: info.groupLabel, value: part.value });
    }
    if (candidates.length === 0) return null;
    const select = document.createElement("wuik-select");
    select.className = "fields-panel__add-part";
    select.dataset.action = "add-part";
    select.setAttribute("aria-label", t("fields.addPart", "Add a part…"));
    select.appendChild(new Option(t("fields.addPart", "Add a part…"), ""));
    for (const candidate of candidates) {
      select.appendChild(new Option(candidate.text, candidate.key));
    }
    select.setAttribute("value", "");
    select.addEventListener("wuik-change", (event) => {
      const key = (event as CustomEvent<{ value: string }>).detail.value;
      const picked = candidates.find((candidate) => candidate.key === key);
      if (picked === undefined) return;
      const info = describeKey(section.name, picked.key);
      const at = insertionIndex(
        section.name,
        section.entries,
        info?.owner ?? null,
        info?.group ?? "",
      );
      options.onAddEntry?.(options.sectionIndex, at, picked.key, picked.value);
      // The second player's and the second team's drawings face inwards from their position.
      if (/^(p2|team2)\./.test(picked.key) && picked.key.endsWith(".spr")) {
        const facing = picked.key.replace(/\.spr$/, ".facing");
        options.onAddEntry?.(options.sectionIndex, at + 1, facing, "-1");
      }
    });
    return select;
  }

  function fieldOf(row: Row): HTMLElement {
    const { entry, entryIndex, info } = row;
    const commit = (newValue: string): void => {
      const oldValue = entry.value;
      entry.value = newValue;
      options.onEntryChange(
        options.sectionIndex,
        entryIndex,
        oldValue,
        newValue,
      );
      showProblem();
    };
    const field = document.createElement("div");
    field.className = "fields-panel__field";
    field.setAttribute("label", entry.key);
    // The boxes inside are named x, y, from, to: the group gives them their context.
    const words = info?.attrLabel ?? entry.key;
    field.setAttribute("role", "group");
    field.setAttribute(
      "aria-label",
      words === entry.key ? entry.key : `${words} (${entry.key})`,
    );
    const head = document.createElement("div");
    head.className = "field__head";
    const name = document.createElement("span");
    name.className = "field__name";
    name.textContent = info?.attrLabel ?? entry.key;
    // A pair of boxes draws the field's name itself.
    name.hidden = info?.control.kind === "numbers" && info.control.count === 2;
    const key = document.createElement("code");
    key.className = "field__key";
    key.textContent = entry.key;
    head.append(name, key);
    if (options.onRemoveEntry !== undefined) {
      const remove = document.createElement("wuik-button");
      remove.setAttribute("variant", "ghost");
      remove.setAttribute("icon", "");
      remove.dataset.action = "remove-entry";
      remove.textContent = "×";
      remove.setAttribute(
        "aria-label",
        t("fields.remove", "Remove the line {{key}}", { key: entry.key }),
      );
      remove.addEventListener("click", () => {
        options.onRemoveEntry?.(options.sectionIndex, entryIndex);
      });
      head.appendChild(remove);
    }
    field.appendChild(head);

    const control = info?.control ?? { kind: "text" as const };
    field.appendChild(
      buildControl({
        entry,
        label: words,
        control,
        commit,
        spriteGroups: options.spriteGroups,
        spritePicker: options.spritePicker,
        fontPicker: options.fontPicker,
        fonts,
        animations,
        onMakeAction: options.onMakeAction,
      }),
    );
    const sentence = textHint(section.name, info) ?? info?.help ?? "";
    if (sentence !== "") {
      const help = document.createElement("p");
      help.className = "field__help";
      help.textContent = sentence;
      field.appendChild(help);
    }
    const problem = document.createElement("p");
    problem.className = "field__error";
    problem.setAttribute("role", "alert");
    field.appendChild(problem);

    function showProblem(): void {
      const message = problemOf(row, options.spriteGroups);
      if (message === null) {
        field.removeAttribute("error");
        problem.textContent = "";
      } else {
        field.setAttribute("error", message);
        problem.textContent = message;
      }
      field.setAttribute("value", entry.value);
    }
    showProblem();
    return field;
  }

  /** The "Add…" choice of a group: the keys the library reads there that the file lacks. */
  function addMenu(id: string, members: Row[]): HTMLElement | null {
    if (options.onAddEntry === undefined || id === OTHER_GROUP) return null;
    const have = new Set(
      members.map((row) => row.entry.key.trim().toLowerCase()),
    );
    const owner =
      members.find((row) => row.info?.owner != null)?.info?.owner ??
      defaultOwner();
    const prefix = (key: string): string => {
      if (isSharedKey(section.name, key) || owner === null) return key;
      return `${owner}.${key}`;
    };
    const candidates: { key: string; text: string; value: string }[] = [];
    for (const entry of addableScalars(section.name, id)) {
      const key = prefix(entry.key);
      if (have.has(key.toLowerCase())) continue;
      const info = describeKey(section.name, key);
      if (info === null) continue;
      candidates.push({ key, text: info.attrLabel, value: entry.defaultValue });
    }
    for (const entry of addableAttrs(id, section.name)) {
      const key = prefix(`${id}.${entry.suffix}`);
      if (have.has(key.toLowerCase())) continue;
      const info = describeKey(section.name, key);
      if (info === null) continue;
      candidates.push({ key, text: info.attrLabel, value: entry.defaultValue });
    }
    if (candidates.length === 0) return null;
    const select = document.createElement("wuik-select");
    select.className = "fields-panel__add";
    select.dataset.action = "add-entry";
    // No visible label: its first choice says it, and its name is for assistive technology.
    select.setAttribute("aria-label", t("fields.add", "Add…"));
    select.appendChild(new Option(t("fields.add", "Add…"), ""));
    for (const candidate of candidates) {
      select.appendChild(
        new Option(
          t("fields.addOption", "{{name}} (starts at {{value}})", {
            name: candidate.text,
            value: candidate.value === "" ? "—" : candidate.value,
          }),
          candidate.key,
        ),
      );
    }
    select.setAttribute("value", "");
    select.addEventListener("wuik-change", (event) => {
      const key = (event as CustomEvent<{ value: string }>).detail.value;
      const picked = candidates.find((candidate) => candidate.key === key);
      if (picked === undefined) return;
      const info = describeKey(section.name, picked.key);
      const at = insertionIndex(
        section.name,
        section.entries,
        info?.owner ?? null,
        info?.group ?? id,
      );
      options.onAddEntry?.(options.sectionIndex, at, picked.key, picked.value);
    });
    return select;
  }

  function defaultOwner(): string | null {
    if (options.player === null) return null;
    return `${options.team === true ? "team" : "p"}${options.player}`;
  }
}
