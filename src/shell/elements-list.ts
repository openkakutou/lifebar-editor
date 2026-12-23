// The list of the lifebar's elements, one row each, with the selected one
// marked. A row is the kit's list row (a real button: Tab reaches it, Enter
// and Space activate it); the arrow keys also move the selection, so a long
// list is walked without a Tab for each row.
import type { EditorElement } from "../elements/editor-elements.ts";
import { t } from "../i18n/i18n.ts";

export type Attention = "none" | "warning" | "error";

export interface ElementsListOptions {
  items: readonly EditorElement[];
  /** Whether an element has something wrong with it, shown on its row. */
  attention(item: EditorElement): Attention;
  /** The user selected the element at this index of `items`. */
  onSelect(index: number): void;
}

export interface ElementsListHandle {
  /** Selects a row without telling `onSelect`, `null` for none. */
  select(index: number | null): void;
}

export function renderElementsList(
  root: HTMLElement,
  options: ElementsListOptions,
): ElementsListHandle {
  root.replaceChildren();
  const list = document.createElement("div");
  list.className = "elements-list";
  list.setAttribute("role", "list");
  const rows: HTMLElement[] = [];
  let selected: number | null = null;

  /** Only one row is a stop of the Tab key (the selected one, or the first): the arrow keys walk the rest. */
  function setTabStop(): void {
    const stop = selected ?? 0;
    rows.forEach((row, rowIndex) => {
      const button = row.shadowRoot?.querySelector("button");
      if (button == null) return;
      if (rowIndex === stop) {
        button.tabIndex = 0;
      } else {
        button.tabIndex = -1;
      }
    });
  }

  function mark(index: number | null): void {
    selected = index;
    rows.forEach((row, rowIndex) => {
      row.toggleAttribute("selected", rowIndex === index);
    });
    setTabStop();
  }

  function choose(index: number): void {
    mark(index);
    options.onSelect(index);
    rows[index].focus();
  }

  options.items.forEach((item, index) => {
    const row = document.createElement("wuik-list-row");
    row.setAttribute("role", "listitem");

    const name = document.createElement("span");
    name.textContent = item.element.name;
    row.appendChild(name);

    if (item.element.player !== null) {
      const player = document.createElement("wuik-tag");
      player.textContent = t("controls.player", "Player {{n}}", {
        n: String(item.element.player),
      });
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
    row.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" && index + 1 < rows.length) {
        event.preventDefault();
        choose(index + 1);
      }
      if (event.key === "ArrowUp" && index > 0) {
        event.preventDefault();
        choose(index - 1);
      }
    });
    rows.push(row);
    list.appendChild(row);
  });

  root.appendChild(list);
  setTabStop();
  // The rows' buttons exist once the kit has upgraded them.
  void customElements.whenDefined("wuik-list-row").then(setTabStop);
  return {
    select(index) {
      mark(index);
      if (selected !== null)
        rows[selected].scrollIntoView?.({ block: "nearest" });
    },
  };
}
