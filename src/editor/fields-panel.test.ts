import { afterEach, describe, expect, it, vi } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import { renderFieldsPanel } from "./fields-panel.ts";

function spriteGroups(): SpriteGroup[] {
  const sprite = (image: number, width: number, height: number) => ({
    group: 9000,
    image,
    width,
    height,
    axisX: 0,
    axisY: 0,
    palette: 0,
  });
  return [{ index: 9000, sprites: [sprite(0, 32, 32), sprite(1, 40, 16)] }];
}

function lifebar(): LifebarDocument {
  return {
    sections: [
      {
        name: "Time",
        line: 1,
        entries: [{ key: "pos", value: "160,27", line: 2 }],
      },
      {
        name: "Lifebar",
        line: 4,
        entries: [
          { key: "pos", value: "0,0", line: 5 },
          { key: "p1.bg0.spr", value: "9000, 0", line: 6 },
          { key: "p2.bg0.spr", value: "9000, 1", line: 7 },
          { key: "p1.face.spr", value: "9000,0", line: 8 },
          { key: "range.x", value: "0,100", line: 9 },
        ],
      },
    ],
  };
}

function render(
  options: {
    document?: LifebarDocument;
    sectionIndex?: number;
    player?: 1 | 2 | 3 | 4 | null;
    spriteGroups?: SpriteGroup[] | null;
    onEntryChange?: (s: number, e: number, o: string, n: string) => void;
  } = {},
): HTMLElement {
  const root = document.createElement("div");
  renderFieldsPanel(root, {
    document: options.document ?? lifebar(),
    sectionIndex: options.sectionIndex ?? 0,
    player: options.player ?? null,
    spriteGroups:
      options.spriteGroups === undefined
        ? spriteGroups()
        : options.spriteGroups,
    onEntryChange: options.onEntryChange ?? (() => {}),
  });
  return root;
}

function change(field: Element, value: string): void {
  field.dispatchEvent(
    new CustomEvent("wuik-change", { detail: { value }, bubbles: true }),
  );
}

function fieldLabelled(root: HTMLElement, label: string): HTMLElement {
  const found = Array.from(root.querySelectorAll("[label]")).find(
    (element) => element.getAttribute("label") === label,
  );
  if (found === undefined) throw new Error(`no field labelled ${label}`);
  return found as HTMLElement;
}

describe("renderFieldsPanel", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows a text field with the key as its label and the value in it for a plain entry", () => {
    const root = render();

    const field = fieldLabelled(root, "pos");
    expect(field.localName).toBe("wuik-text-input");
    expect(field.getAttribute("value")).toBe("160,27");
  });

  it("commits an edit trimmed, into the entry, and reports the old and the new value", () => {
    const onEntryChange = vi.fn();
    const source = lifebar();
    const root = render({ document: source, onEntryChange });

    change(fieldLabelled(root, "pos"), "  167,27 ");

    expect(source.sections[0].entries[0].value).toBe("167,27");
    expect(onEntryChange).toHaveBeenCalledExactlyOnceWith(
      0,
      0,
      "160,27",
      "167,27",
    );
  });

  it("commits nothing when the value did not change", () => {
    const onEntryChange = vi.fn();
    const root = render({ onEntryChange });

    change(fieldLabelled(root, "pos"), "160,27 ");

    expect(onEntryChange).not.toHaveBeenCalled();
  });

  it("shows only the entries of the element's player and the entries every player shares, with their real indices", () => {
    const onEntryChange = vi.fn();
    const root = render({ sectionIndex: 1, player: 2, onEntryChange });

    const labels = Array.from(root.querySelectorAll("[label]")).map((element) =>
      element.getAttribute("label"),
    );
    expect(labels).toEqual(["pos", "p2.bg0.spr", "range.x"]);

    change(fieldLabelled(root, "range.x"), "0,50");
    expect(onEntryChange).toHaveBeenCalledWith(1, 4, "0,100", "0,50");
  });

  it("offers a sprite reference as a choice among the sheet's sprites, the current one chosen", () => {
    const root = render({ sectionIndex: 1, player: 1 });

    const select = fieldLabelled(root, "p1.bg0.spr");
    expect(select.localName).toBe("wuik-select");
    expect(select.getAttribute("value")).toBe("9000,0");
    const options = Array.from(select.querySelectorAll("option")).map(
      (option) => [option.value, option.textContent],
    );
    expect(options).toEqual([
      ["", "— none —"],
      ["9000,0", "9000, 0 (32×32)"],
      ["9000,1", "9000, 1 (40×16)"],
    ]);
  });

  it("commits the chosen sprite as 'group, image', and none as an empty value", () => {
    const onEntryChange = vi.fn();
    const root = render({ sectionIndex: 1, player: 1, onEntryChange });

    change(fieldLabelled(root, "p1.bg0.spr"), "9000,1");
    expect(onEntryChange).toHaveBeenLastCalledWith(1, 1, "9000, 0", "9000, 1");

    change(fieldLabelled(root, "p1.bg0.spr"), "");
    expect(onEntryChange).toHaveBeenLastCalledWith(1, 1, "9000, 1", "");
  });

  it("says next to a sprite field that the reference names no sprite of the sheet", () => {
    const source = lifebar();
    source.sections[1].entries[1].value = "9000, 7";
    const root = render({ document: source, sectionIndex: 1, player: 1 });

    const select = fieldLabelled(root, "p1.bg0.spr");
    expect(select.getAttribute("error")).toBe(
      '"p1.bg0.spr" does not match any sprite in the loaded sheet: Ikemen GO draws nothing for it and carries on.',
    );
    expect(select.getAttribute("value")).toBe("");
  });

  it("does not check a face against the sheet, and shows it as a plain text, whatever it names", () => {
    const source = lifebar();
    source.sections[1].entries[3].value = "9001,5";
    const root = render({ document: source, sectionIndex: 1, player: 1 });

    const face = fieldLabelled(root, "p1.face.spr");
    expect(face.localName).toBe("wuik-text-input");
    expect(face.hasAttribute("error")).toBe(false);
  });

  it("shows a sprite reference as a disabled text with a hint while no sheet is loaded", () => {
    const root = render({
      sectionIndex: 1,
      player: 1,
      spriteGroups: null,
    });

    const field = fieldLabelled(root, "p1.bg0.spr");
    expect(field.localName).toBe("wuik-text-input");
    expect(field.hasAttribute("disabled")).toBe(true);
    expect(field.getAttribute("value")).toBe("9000, 0");
    expect(field.getAttribute("hint")).toBe(
      "Load a sprite sheet to assign a sprite here.",
    );
  });

  it("says next to the field that a value with a semicolon cannot be saved, once it is committed", () => {
    const root = render();

    const field = fieldLabelled(root, "pos");
    expect(field.hasAttribute("error")).toBe(false);
    change(field, "1;2");

    expect(field.getAttribute("error")).toBe(
      '"pos" contains a ";", which this file format can\'t store in a value.',
    );
    change(field, "1,2");
    expect(field.hasAttribute("error")).toBe(false);
  });

  it("says the element has no properties for a section with no entry", () => {
    const source: LifebarDocument = {
      sections: [{ name: "Empty", line: 1, entries: [] }],
    };
    const root = render({ document: source });

    expect(root.textContent).toContain("This element has no properties.");
  });
});

describe("renderFieldsPanel, a team's half", () => {
  it("shows only the entries of that team and the ones both share", () => {
    const source: LifebarDocument = {
      sections: [
        {
          name: "Action",
          line: 1,
          entries: [
            { key: "team1.pos", value: "10,95", line: 2 },
            { key: "team2.pos", value: "309,95", line: 3 },
            { key: "displaytime", value: "90", line: 4 },
          ],
        },
      ],
    };
    const root = render({ document: source, sectionIndex: 0, player: 2 });

    const labels = Array.from(root.querySelectorAll("[label]")).map((element) =>
      element.getAttribute("label"),
    );
    expect(labels).toEqual(["team2.pos", "displaytime"]);
  });
});
