import { attachListNavigation } from "@openkakutou/web-ui-kit";
import type { EditorElement } from "../elements/editor-elements.ts";
// The list of the lifebar's elements, one row each, with the selected one
// marked. A row is the kit's list row (a real button: Enter and Space activate
// it). The list is one stop of the Tab key; the arrow keys, Home and End move
// between the rows and typing the start of a name goes to it (see
// `list-navigation.ts`). The sections of the single match come first; the
// sections of each team mode and the `[Begin Action]` blocks are grouped apart
// and folded; a filter by name shows only the elements that hold it, in the
// groups it opens.
import {
  GROUP_ORDER,
  type GroupId,
  groupOf,
  matchesFilter,
} from "../elements/element-groups.ts";
import { t } from "../i18n/i18n.ts";

export type Attention = "none" | "warning" | "error";

/** What the list remembers when it is built again: the groups opened and the filter. Owned by the page. */
export interface ElementsListView {
  opened: Set<GroupId>;
  filter: string;
}

export function newElementsListView(): ElementsListView {
  return { opened: new Set(), filter: "" };
}

export interface ElementsListOptions {
  items: readonly EditorElement[];
  /** Whether an element has something wrong with it, shown on its row. */
  attention(item: EditorElement): Attention;
  /** The user selected the element at this index of `items`. */
  onSelect(index: number): void;
  view: ElementsListView;
}

export interface ElementsListHandle {
  /** Selects a row without telling `onSelect`, `null` for none; opens its group. */
  select(index: number | null): void;
}

function groupTitle(group: GroupId, count: number): string {
  const n = String(count);
  switch (group) {
    case "simul":
      return t("elements.groupSimul", "Simul mode ({{n}})", { n });
    case "turns":
      return t("elements.groupTurns", "Turns mode ({{n}})", { n });
    case "tag":
      return t("elements.groupTag", "Tag mode ({{n}})", { n });
    case "action":
      return t("elements.groupAction", "Begin Action blocks ({{n}})", { n });
    case "main":
      return "";
  }
}

export function renderElementsList(
  root: HTMLElement,
  options: ElementsListOptions,
): ElementsListHandle {
  root.replaceChildren();
  const { view } = options;
  const rows: HTMLElement[] = [];
  const groupOfRow: GroupId[] = [];
  const bodies = new Map<GroupId, HTMLElement>();
  const toggles = new Map<GroupId, HTMLElement>();
  const sections = new Map<GroupId, HTMLElement>();
  let selected: number | null = null;

  const filterField = document.createElement("wuik-text-input");
  filterField.className = "elements-list__filter";
  filterField.setAttribute("type", "search");
  filterField.setAttribute(
    "label",
    t("elements.filterLabel", "Filter by name"),
  );
  filterField.setAttribute("value", view.filter);
  const status = document.createElement("p");
  status.className = "elements-list__status";
  status.setAttribute("role", "status");
  const list = document.createElement("div");
  list.className = "elements-list";
  root.append(filterField, status, list);

  function rowMatches(index: number): boolean {
    return matchesFilter(options.items[index].element, view.filter);
  }

  /** Shows what the filter and the folds leave, with no new row built. */
  function applyView(): void {
    const filtering = view.filter.trim() !== "";
    let matching = 0;
    rows.forEach((row, index) => {
      const matches = rowMatches(index);
      row.hidden = !matches;
      if (matches) matching += 1;
    });
    for (const group of GROUP_ORDER) {
      const section = sections.get(group);
      const body = bodies.get(group);
      const toggle = toggles.get(group);
      if (section === undefined || body === undefined) continue;
      if (toggle === undefined) continue;
      const hasMatch = rows.some(
        (_, index) => groupOfRow[index] === group && rowMatches(index),
      );
      section.hidden = filtering && !hasMatch;
      // A filter opens the groups it finds something in.
      const open = filtering || view.opened.has(group);
      body.hidden = !open;
      toggle.toggleAttribute("expanded", open);
    }
    if (!filtering) {
      status.textContent = "";
    } else if (matching === 0) {
      status.textContent = t(
        "elements.noMatch",
        "No element matches “{{filter}}”.",
        { filter: view.filter.trim() },
      );
    } else if (matching === 1) {
      status.textContent = t("elements.matchesOne", "{{n}} element matches.", {
        n: String(matching),
      });
    } else {
      status.textContent = t("elements.matchesMany", "{{n}} elements match.", {
        n: String(matching),
      });
    }
  }

  const grouped = new Map<GroupId, number[]>();
  options.items.forEach((item, index) => {
    const group = groupOf(item.element);
    grouped.set(group, [...(grouped.get(group) ?? []), index]);
  });

  function buildRow(index: number): HTMLElement {
    const item = options.items[index];
    const row = document.createElement("wuik-list-row");
    row.setAttribute("role", "listitem");

    const name = document.createElement("span");
    name.textContent = item.element.name;
    row.appendChild(name);

    if (item.element.player !== null) {
      const player = document.createElement("wuik-tag");
      const n = String(item.element.player);
      if (item.element.team) {
        player.textContent = t("elements.team", "Team {{n}}", { n });
      } else {
        player.textContent = t("controls.player", "Player {{n}}", { n });
      }
      row.appendChild(player);
    }

    const attention = options.attention(item);
    if (attention !== "none") {
      const badge = document.createElement("wuik-badge");
      badge.slot = "end";
      badge.setAttribute("variant", attention);
      badge.setAttribute(
        "label",
        t("elements.badgeProblem", "Has a problem to look at"),
      );
      row.appendChild(badge);
    }
    row.addEventListener("click", () => choose(index));
    return row;
  }

  for (const group of GROUP_ORDER) {
    const indices = grouped.get(group) ?? [];
    if (indices.length === 0) continue;
    const body = document.createElement("div");
    body.className = "elements-list__rows";
    body.setAttribute("role", "list");
    for (const index of indices) {
      const row = buildRow(index);
      rows[index] = row;
      groupOfRow[index] = group;
      body.appendChild(row);
    }
    bodies.set(group, body);
    const section = document.createElement("div");
    section.className = "elements-list__group";
    sections.set(group, section);
    if (group === "main") {
      // The single match has no heading and is never folded.
      view.opened.add("main");
      const noToggle = document.createElement("span");
      toggles.set(group, noToggle);
      section.append(body);
    } else {
      // The kit's row for the header of a group that opens and closes, inside a heading.
      const toggle = document.createElement("wuik-list-row");
      toggle.className = "elements-list__group-toggle";
      toggle.setAttribute("expandable", "");
      toggle.setAttribute("heading-level", "3");
      toggle.dataset.typeahead = groupTitle(group, indices.length);
      toggle.textContent = groupTitle(group, indices.length);
      toggle.addEventListener("wuik-toggle", (event) => {
        const { expanded } = (event as CustomEvent<{ expanded: boolean }>)
          .detail;
        // A filter holds the groups it found something in open whatever is asked.
        if (view.filter.trim() === "") {
          if (expanded) {
            view.opened.add(group);
          } else {
            view.opened.delete(group);
          }
        }
        applyView();
      });
      toggles.set(group, toggle);
      section.append(toggle, body);
    }
    list.appendChild(section);
  }

  attachListNavigation(list, {
    preferredRow: () => (selected === null ? null : rows[selected]),
  });

  filterField.addEventListener("wuik-input", (event) => {
    view.filter = (event as CustomEvent<{ value: string }>).detail.value;
    applyView();
  });

  function mark(index: number | null): void {
    selected = index;
    rows.forEach((row, rowIndex) => {
      row.toggleAttribute("selected", rowIndex === index);
    });
    // shortcut: the kit's navigation paints its tab stop when a row comes, goes, hides or is
    // used, not when the page selects one; hiding and showing the row in one task makes it paint
    // (the kit could observe `selected` or offer a `refresh()`).
    if (index !== null) {
      rows[index].hidden = true;
      rows[index].hidden = !rowMatches(index);
    }
  }

  function choose(index: number): void {
    mark(index);
    options.onSelect(index);
    rows[index].focus();
  }

  applyView();
  return {
    select(index) {
      if (index !== null) view.opened.add(groupOfRow[index]);
      mark(index);
      applyView();
      if (selected !== null)
        rows[selected].scrollIntoView?.({ block: "nearest" });
    },
  };
}
