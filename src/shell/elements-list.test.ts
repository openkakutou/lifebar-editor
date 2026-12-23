import "@openkakutou/web-ui-kit";
import { describe, expect, it, vi } from "vitest";
import type { EditorElement } from "../elements/editor-elements.ts";
import { renderElementsList } from "./elements-list.ts";

function item(
  sectionIndex: number,
  name: string,
  player: EditorElement["element"]["player"] = null,
): EditorElement {
  return {
    sectionIndex,
    element: { name, line: 1, player, mode: null, sprites: [] },
  };
}

const items = [item(0, "Time"), item(1, "Lifebar", 1), item(1, "Lifebar", 2)];

function rows(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll("wuik-list-row"));
}

function render(onSelect = vi.fn(), attention = () => "none" as const) {
  const root = document.createElement("div");
  const handle = renderElementsList(root, { items, attention, onSelect });
  return { root, handle, onSelect };
}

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

  it("moves the selection with the arrow keys and stops at the ends", () => {
    const { root, handle, onSelect } = render();
    handle.select(1);

    rows(root)[1].dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(onSelect).toHaveBeenLastCalledWith(2);

    rows(root)[2].dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(onSelect).toHaveBeenCalledTimes(1);

    rows(root)[2].dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
    );
    expect(onSelect).toHaveBeenLastCalledWith(1);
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
    expect(stops()).toEqual([-1, -1, 0]);

    rows(root)[1].click();
    expect(stops()).toEqual([-1, 0, -1]);
  });
});
