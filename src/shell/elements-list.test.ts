import "@openkakutou/web-ui-kit";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EditorElement } from "../elements/editor-elements.ts";
import {
  type ElementsListView,
  newElementsListView,
  renderElementsList,
} from "./elements-list.ts";

function item(
  sectionIndex: number,
  name: string,
  player: EditorElement["element"]["player"] = null,
  mode: EditorElement["element"]["mode"] = null,
): EditorElement {
  return {
    sectionIndex,
    element: { name, line: 1, player, team: false, mode, sprites: [] },
  };
}

const items = [item(0, "Time"), item(1, "Lifebar", 1), item(1, "Lifebar", 2)];

/** The rows of the elements, not the headings of the groups (which are rows of the kit too). */
function rows(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      "wuik-list-row:not(.elements-list__group-toggle)",
    ),
  );
}

function render(
  onSelect = vi.fn(),
  attention = () => "none" as const,
  given: readonly EditorElement[] = items,
  view: ElementsListView = newElementsListView(),
) {
  const root = document.createElement("div");
  document.body.append(root);
  const handle = renderElementsList(root, {
    items: given,
    attention,
    onSelect,
    view,
  });
  return { root, handle, onSelect, view };
}

function press(row: HTMLElement, key: string): void {
  row.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, composed: true }),
  );
}

function filterBy(root: HTMLElement, value: string): void {
  const field = root.querySelector("wuik-text-input") as HTMLElement;
  field.dispatchEvent(
    new CustomEvent("wuik-input", { detail: { value }, bubbles: true }),
  );
}

/** The rows a person can see: not hidden themselves, nor inside a folded or hidden part. */
function shown(root: HTMLElement): string[] {
  return rows(root)
    .filter((row) => {
      let part: HTMLElement | null = row;
      while (part !== null && part !== root) {
        if (part.hidden) return false;
        part = part.parentElement;
      }
      return true;
    })
    .map((row) => row.querySelector("span")?.textContent ?? "");
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("renderElementsList", () => {
  it("shows a row for each element, a player's half carrying the player's name", () => {
    const { root } = render();

    expect(
      rows(root).map((row) => row.querySelector("span")?.textContent),
    ).toEqual(["Time", "Lifebar", "Lifebar"]);
    expect(
      rows(root).map(
        (row) => row.querySelector("wuik-tag")?.textContent ?? null,
      ),
    ).toEqual([null, "Player 1", "Player 2"]);
  });

  it("cuts a long name with the kit's own ellipsis and tooltip, the player's name kept at the end", () => {
    const { root } = render();

    for (const row of rows(root)) {
      expect(row.hasAttribute("truncate")).toBe(true);
      expect(row.hasAttribute("title")).toBe(false);
    }
    const tag = rows(root)[1].querySelector("wuik-tag");
    expect(tag?.getAttribute("slot")).toBe("end");
  });

  it("selects the row that is clicked and says which element it is", () => {
    const { root, onSelect } = render();

    rows(root)[1].click();

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(1);
    expect(rows(root).map((row) => row.hasAttribute("selected"))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it("moves the focus with the arrow keys, Home and End without selecting, and Enter selects", async () => {
    const { root, onSelect } = render();
    await customElements.whenDefined("wuik-list-row");
    const [first, second, third] = rows(root);
    const inner = (row: HTMLElement) => row.shadowRoot?.querySelector("button");

    press(first, "ArrowDown");
    expect(second.shadowRoot?.activeElement).toBe(inner(second));
    press(second, "End");
    expect(third.shadowRoot?.activeElement).toBe(inner(third));
    press(third, "Home");
    expect(first.shadowRoot?.activeElement).toBe(inner(first));
    expect(onSelect).not.toHaveBeenCalled();

    second.click();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("goes to the next row whose name starts with what is typed", async () => {
    const { root } = render();
    await customElements.whenDefined("wuik-list-row");
    const [first, second, third] = rows(root);
    const focused = (row: HTMLElement) =>
      row.shadowRoot?.activeElement === row.shadowRoot?.querySelector("button");

    press(first, "l");
    expect(focused(second)).toBe(true);

    // Typed after a pause, "l" starts a new search from the row it is on.
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 2000);
    press(second, "l");
    expect(focused(third)).toBe(true);
    expect(focused(first)).toBe(false);
    vi.restoreAllMocks();
  });

  it("selects without telling the page when the page itself selects", () => {
    const { root, handle, onSelect } = render();

    handle.select(2);

    expect(onSelect).not.toHaveBeenCalled();
    expect(rows(root)[2].hasAttribute("selected")).toBe(true);
    handle.select(null);
    expect(rows(root).some((row) => row.hasAttribute("selected"))).toBe(false);
  });

  it("marks an element that has something wrong with a badge that says so in words", () => {
    const root = document.createElement("div");
    renderElementsList(root, {
      items,
      attention: (entry) => (entry.sectionIndex === 0 ? "warning" : "none"),
      onSelect: () => {},
      view: newElementsListView(),
    });

    const badges = Array.from(root.querySelectorAll("wuik-badge"));
    expect(badges).toHaveLength(1);
    expect(badges[0].getAttribute("variant")).toBe("warning");
    expect(badges[0].getAttribute("label")).toBe("Has a problem to look at");
    expect(rows(root)[0].contains(badges[0])).toBe(true);
  });

  it("is one stop of the Tab key, on the selected row (the first when none is), so the arrow keys walk the list", async () => {
    const { root, handle } = render();
    await customElements.whenDefined("wuik-list-row");
    const stops = () =>
      rows(root).map(
        (row) => row.shadowRoot?.querySelector("button")?.tabIndex,
      );

    expect(stops()).toEqual([0, -1, -1]);

    handle.select(2);
    await Promise.resolve();
    expect(stops()).toEqual([-1, -1, 0]);

    // A click on a row focuses its button, which is what makes it the stop.
    rows(root)[1].shadowRoot?.querySelector("button")?.focus();
    expect(stops()).toEqual([-1, 0, -1]);
  });
});

const grouped: EditorElement[] = [
  item(0, "Info"),
  item(1, "Simul Lifebar", 1, "simul"),
  item(1, "Simul Lifebar", 2, "simul"),
  item(2, "Turns Lifebar", 1, "turns"),
  item(3, "Tag Lifebar", 1, "tag"),
  item(4, "Begin Action 40"),
  item(5, "Lifebar", 1),
  item(6, "Time"),
];

function headings(root: HTMLElement): string[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(".elements-list__group-toggle"),
  )
    .filter((heading) => !heading.parentElement?.hidden)
    .map((heading) => heading.textContent ?? "");
}

/** A group's heading is the kit's row: a click on its own button opens or folds it. */
function toggleOf(root: HTMLElement, index: number): HTMLElement {
  return root.querySelectorAll<HTMLElement>(".elements-list__group-toggle")[
    index
  ];
}

function clickHeading(heading: HTMLElement): void {
  heading.shadowRoot?.querySelector("button")?.click();
}

describe("renderElementsList, groups", () => {
  it("lists the single match first, then each mode, then the action blocks, the groups folded", () => {
    const { root } = render(vi.fn(), () => "none", grouped);

    expect(shown(root)).toEqual(["Info", "Lifebar", "Time"]);
    expect(headings(root)).toEqual([
      "Simul mode (2)",
      "Turns mode (1)",
      "Tag mode (1)",
      "Begin Action blocks (1)",
    ]);
  });

  it("keeps the index of each element in the items whatever its place in the list", () => {
    const { root, onSelect } = render(vi.fn(), () => "none", grouped);

    // Listed second (after Info), though it is the seventh section of the file.
    rows(root)[1].click();

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(6);
  });

  it("opens and folds a group with its heading, and says which with aria-expanded", () => {
    const { root } = render(vi.fn(), () => "none", grouped);
    const turns = toggleOf(root, 1);

    expect(turns.hasAttribute("expanded")).toBe(false);
    clickHeading(turns);
    expect(turns.hasAttribute("expanded")).toBe(true);
    expect(shown(root)).toContain("Turns Lifebar");
    clickHeading(turns);
    expect(shown(root)).not.toContain("Turns Lifebar");
  });

  it("keeps a group open across a new list built with the same view", () => {
    const view = newElementsListView();
    const first = render(vi.fn(), () => "none", grouped, view);
    clickHeading(toggleOf(first.root, 0));

    const second = render(vi.fn(), () => "none", grouped, view);

    expect(shown(second.root)).toContain("Simul Lifebar");
  });

  it("makes each heading a heading of the page that assistive technology can list", () => {
    const { root } = render(vi.fn(), () => "none", grouped);

    for (const heading of root.querySelectorAll(
      ".elements-list__group-toggle",
    )) {
      expect(heading.getAttribute("heading-level")).toBe("3");
      expect(heading.hasAttribute("expandable")).toBe(true);
    }
  });

  it("opens the group of the element the page selects", () => {
    const { root, handle } = render(vi.fn(), () => "none", grouped);

    handle.select(4);

    expect(shown(root)).toContain("Tag Lifebar");
    expect(
      rows(root).find((row) => row.hasAttribute("selected"))?.textContent,
    ).toContain("Tag Lifebar");
  });
});

describe("renderElementsList, filter", () => {
  it("is the kit's search field, with its clear button", () => {
    const { root } = render(vi.fn(), () => "none", grouped);

    expect(root.querySelector("wuik-text-input")?.getAttribute("type")).toBe(
      "search",
    );
  });

  it("shows only the elements whose name holds the filter, in the groups it opens", () => {
    const { root } = render(vi.fn(), () => "none", grouped);

    filterBy(root, "life");

    expect(shown(root)).toEqual([
      "Lifebar",
      "Simul Lifebar",
      "Simul Lifebar",
      "Turns Lifebar",
      "Tag Lifebar",
    ]);
    expect(headings(root).join("|")).toContain("Simul mode (2)");
  });

  it("hides a group none of whose elements matches, and says how many elements match", () => {
    const { root } = render(vi.fn(), () => "none", grouped);

    filterBy(root, "action");

    expect(shown(root)).toEqual(["Begin Action 40"]);
    expect(headings(root)).toEqual(["Begin Action blocks (1)"]);
    expect(root.querySelector(".elements-list__status")?.textContent).toBe(
      "1 element matches.",
    );
  });

  it("says so when nothing matches, and brings everything back when cleared", () => {
    const { root } = render(vi.fn(), () => "none", grouped);

    filterBy(root, "zzz");
    expect(shown(root)).toEqual([]);
    expect(root.querySelector(".elements-list__status")?.textContent).toBe(
      "No element matches “zzz”.",
    );

    filterBy(root, "");
    expect(shown(root)).toEqual(["Info", "Lifebar", "Time"]);
    expect(root.querySelector(".elements-list__status")?.textContent).toBe("");
  });

  it("keeps the filter across a new list built with the same view", () => {
    const view = newElementsListView();
    const first = render(vi.fn(), () => "none", grouped, view);
    filterBy(first.root, "time");

    const second = render(vi.fn(), () => "none", grouped, view);

    expect(shown(second.root)).toEqual(["Time"]);
    expect(
      second.root.querySelector("wuik-text-input")?.getAttribute("value"),
    ).toBe("time");
  });

  it("walks only the rows the filter leaves, with the arrow keys", async () => {
    const { root } = render(vi.fn(), () => "none", grouped);
    await customElements.whenDefined("wuik-list-row");
    filterBy(root, "time");
    await Promise.resolve();

    const visible = rows(root).filter((row) => !row.hidden);
    expect(visible).toHaveLength(1);
    const inner = (row: HTMLElement) => row.shadowRoot?.querySelector("button");
    expect(inner(visible[0])?.tabIndex).toBe(0);
    expect(inner(rows(root)[0])?.tabIndex).toBe(-1);
  });
});

describe("renderElementsList, a team's half", () => {
  it("names the half after the team, not a player", () => {
    const given: EditorElement[] = [
      {
        sectionIndex: 0,
        element: {
          name: "Action",
          line: 1,
          player: 2,
          team: true,
          mode: null,
          sprites: [],
        },
      },
    ];
    const { root } = render(vi.fn(), () => "none", given);

    expect(root.querySelector("wuik-tag")?.textContent).toBe("Team 2");
  });
});
