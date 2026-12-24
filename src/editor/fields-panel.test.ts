import { afterEach, describe, expect, it, vi } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import { renderFieldsPanel } from "./fields-panel.ts";
import type { SpritePicker, SpritePickerRequest } from "./sprite-picker.ts";

function stubPicker() {
  const opened: SpritePickerRequest[] = [];
  const thumbnails: [number, number][] = [];
  const picker: SpritePicker & {
    opened: SpritePickerRequest[];
    thumbnails: [number, number][];
  } = {
    opened,
    thumbnails,
    open: (request) => {
      opened.push(request);
    },
    drawThumbnail: (_canvas, group, image) => {
      thumbnails.push([group, image]);
    },
  };
  return picker;
}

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
    spritePicker?: SpritePicker;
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
    spritePicker: options.spritePicker,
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

  it("shows a sprite reference with its thumbnail, its number and size, and a button that opens the picker", () => {
    const picker = stubPicker();
    const root = render({ sectionIndex: 1, player: 1, spritePicker: picker });

    const field = fieldLabelled(root, "p1.bg0.spr");
    expect(field.localName).toBe("div");
    expect(field.getAttribute("value")).toBe("9000,0");
    expect(field.querySelector(".sprite-field__value")?.textContent).toBe(
      "9000, 0 (32×32)",
    );
    expect(picker.thumbnails).toEqual([[9000, 0]]);
    const button = field.querySelector("wuik-button");
    expect(button?.getAttribute("aria-label")).toBe(
      "Choose a sprite for p1.bg0.spr",
    );
  });

  it("opens the picker on the field's current sprite, and commits what it picks as 'group, image', or an empty value for none", () => {
    const onEntryChange = vi.fn();
    const picker = stubPicker();
    const root = render({
      sectionIndex: 1,
      player: 1,
      onEntryChange,
      spritePicker: picker,
    });

    fieldLabelled(root, "p1.bg0.spr")
      .querySelector<HTMLElement>("wuik-button")
      ?.click();
    expect(picker.opened[0].key).toBe("p1.bg0.spr");
    expect(picker.opened[0].current).toEqual({ group: 9000, image: 0 });

    picker.opened[0].onPick({ group: 9000, image: 1 });
    expect(onEntryChange).toHaveBeenLastCalledWith(1, 1, "9000, 0", "9000, 1");
    expect(fieldLabelled(root, "p1.bg0.spr").getAttribute("value")).toBe(
      "9000,1",
    );

    fieldLabelled(root, "p1.bg0.spr")
      .querySelector<HTMLElement>("wuik-button")
      ?.click();
    picker.opened[1].onPick(null);
    expect(onEntryChange).toHaveBeenLastCalledWith(1, 1, "9000, 1", "");
    expect(
      fieldLabelled(root, "p1.bg0.spr").querySelector(".sprite-field__value")
        ?.textContent,
    ).toBe("— none —");
  });

  it("says next to a sprite field that the reference names no sprite of the sheet, and opens the picker on none", () => {
    const source = lifebar();
    source.sections[1].entries[1].value = "9000, 7";
    const picker = stubPicker();
    const root = render({
      document: source,
      sectionIndex: 1,
      player: 1,
      spritePicker: picker,
    });

    const field = fieldLabelled(root, "p1.bg0.spr");
    const message =
      '"p1.bg0.spr" does not match any sprite in the loaded sheet: Ikemen GO draws nothing for it and carries on.';
    expect(field.getAttribute("error")).toBe(message);
    expect(field.querySelector(".sprite-field__error")?.textContent).toBe(
      message,
    );
    expect(field.getAttribute("value")).toBe("");
    field.querySelector<HTMLElement>("wuik-button")?.click();
    expect(picker.opened[0].current).toBeNull();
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

describe("renderFieldsPanel, a [Combo]", () => {
  function combo(): LifebarDocument {
    return {
      sections: [
        {
          name: "Combo",
          line: 1,
          entries: [
            { key: "team1.pos", value: "10,98", line: 2 },
            { key: "team1.counter.shake", value: "1", line: 3 },
            { key: "team1.text.text", value: "%i HITS!\\n%d", line: 4 },
            { key: "team1.text.facing", value: "1", line: 5 },
            { key: "team1.counter.font", value: "ten", line: 6 },
            { key: "team1.nonsense", value: "x", line: 7 },
            { key: "team2.pos", value: "309,98", line: 8 },
            { key: "format.decimal.places", value: "0", line: 9 },
          ],
        },
      ],
    };
  }

  it("shows a flag as a switch, and commits 1 or 0", () => {
    const onEntryChange = vi.fn();
    const source = combo();
    const root = render({ document: source, player: 1, onEntryChange });

    const field = fieldLabelled(root, "team1.counter.shake");
    expect(field.localName).toBe("wuik-switch");
    expect(field.hasAttribute("checked")).toBe(true);
    field.dispatchEvent(
      new CustomEvent("wuik-change", {
        detail: { checked: false },
        bubbles: true,
      }),
    );

    expect(source.sections[0].entries[1].value).toBe("0");
    expect(onEntryChange).toHaveBeenCalledExactlyOnceWith(0, 1, "1", "0");
  });

  it("shows a facing as a choice between 1 and -1", () => {
    const root = render({ document: combo(), player: 1 });

    const field = fieldLabelled(root, "team1.text.facing");
    expect(field.localName).toBe("wuik-select");
    expect(field.getAttribute("value")).toBe("1");
  });

  it("says what is wrong with a value the library would not read as the key's numbers, and clears it once fixed", () => {
    const root = render({ document: combo(), player: 1 });

    const field = fieldLabelled(root, "team1.counter.font");
    expect(field.getAttribute("error")).toBe(
      "Write 7 whole number(s) at most, separated by commas.",
    );
    change(field, "2,4,1");
    expect(field.hasAttribute("error")).toBe(false);
  });

  it("explains what a text takes: the counts and the line break", () => {
    const root = render({ document: combo(), player: 1 });

    expect(fieldLabelled(root, "team1.text.text").getAttribute("hint")).toBe(
      "%i is the hits, %d the damage, %p its share of the life; \\n starts a new line.",
    );
  });

  it("keeps a key the library does not read, and a number it does, as plain fields", () => {
    const root = render({ document: combo(), player: 1 });

    expect(fieldLabelled(root, "team1.nonsense").localName).toBe(
      "wuik-text-input",
    );
    expect(fieldLabelled(root, "team1.nonsense").hasAttribute("error")).toBe(
      false,
    );
    expect(fieldLabelled(root, "team1.pos").localName).toBe("wuik-text-input");
    expect(fieldLabelled(root, "team1.pos").hasAttribute("error")).toBe(false);
  });

  it("also types the decimal format both teams share", () => {
    const root = render({ document: combo(), player: 2 });

    const field = fieldLabelled(root, "format.decimal.places");
    change(field, "x");
    expect(field.getAttribute("error")).toBe(
      "Write 1 whole number(s) at most, separated by commas.",
    );
  });

  it("types nothing in another section, whose keys happen to be named alike", () => {
    const other: LifebarDocument = {
      sections: [
        {
          name: "Time",
          line: 1,
          entries: [{ key: "counter.font", value: "ten", line: 2 }],
        },
      ],
    };
    const root = render({ document: other });

    expect(fieldLabelled(root, "counter.font").hasAttribute("error")).toBe(
      false,
    );
  });
});
