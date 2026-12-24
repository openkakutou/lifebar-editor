import "@openkakutou/web-ui-kit";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { initAppI18n } from "../i18n/i18n.ts";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { SpriteGroup } from "../wasm/types.ts";
import { type FieldsPanelView, renderFieldsPanel } from "./fields-panel.ts";
import type { FontPicker } from "./font-picker.ts";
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
        name: "Files",
        line: 1,
        entries: [
          { key: "font1", value: "font/num.fnt", line: 2 },
          { key: "font2", value: "font/name.fnt", line: 3 },
        ],
      },
      {
        name: "Begin Action 40",
        line: 4,
        entries: [],
      },
      {
        name: "Lifebar",
        line: 6,
        entries: [
          { key: "p1.pos", value: "10, 20", line: 7 },
          { key: "p1.bg0.spr", value: "9000, 0", line: 8 },
          { key: "p1.bg0.scale", value: "0.5,0.5", line: 9 },
          { key: "p1.front.anim", value: "40", line: 10 },
          { key: "p1.front.facing", value: "-1", line: 11 },
          { key: "p1.value.font", value: "2,0,1,255,0,0,200", line: 12 },
          { key: "p1.mystery", value: "x", line: 13 },
          { key: "p2.pos", value: "300,20", line: 14 },
          { key: "mid.freeze", value: "1", line: 15 },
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
    team?: boolean;
    spriteGroups?: SpriteGroup[] | null;
    spritePicker?: SpritePicker;
    fontPicker?: FontPicker;
    view?: FieldsPanelView;
    onEntryChange?: (s: number, e: number, o: string, n: string) => void;
    onAddEntry?: (s: number, at: number, key: string, value: string) => void;
    onRemoveEntry?: (s: number, e: number) => void;
    copyToPlayerTwo?: { missing: number; run: () => void };
    onMakeAction?: (number: number) => void;
  } = {},
): HTMLElement {
  const root = document.createElement("div");
  document.body.appendChild(root);
  renderFieldsPanel(root, {
    document: options.document ?? lifebar(),
    sectionIndex: options.sectionIndex ?? 2,
    player: options.player === undefined ? 1 : options.player,
    team: options.team,
    spriteGroups:
      options.spriteGroups === undefined
        ? spriteGroups()
        : options.spriteGroups,
    spritePicker: options.spritePicker,
    fontPicker: options.fontPicker,
    view: options.view,
    onEntryChange: options.onEntryChange ?? (() => {}),
    onAddEntry: options.onAddEntry,
    onRemoveEntry: options.onRemoveEntry,
    copyToPlayerTwo: options.copyToPlayerTwo,
    onMakeAction: options.onMakeAction,
  });
  return root;
}

function change(field: Element, value: string): void {
  field.dispatchEvent(
    new CustomEvent("wuik-change", { detail: { value }, bubbles: true }),
  );
}

function field(root: HTMLElement, key: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(
    `.fields-panel__field[label="${key}"]`,
  );
  if (found === null) throw new Error(`no field ${key}`);
  return found;
}

/** The kit's pair of two number boxes a two-number field is. */
function pairOf(root: HTMLElement, key: string): HTMLElement {
  const found = field(root, key).querySelector<HTMLElement>("wuik-field-pair");
  if (found === null) throw new Error(`no pair in ${key}`);
  return found;
}

/** A box of the pair is typed in and left: the pair reports both values. */
function changePair(pair: HTMLElement, first: string, second: string): void {
  pair.dispatchEvent(
    new CustomEvent("wuik-change", {
      detail: { first, second },
      bubbles: true,
    }),
  );
}

function groups(root: HTMLElement): string[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(".fields-panel__group"),
    (group) => group.dataset.group ?? "",
  );
}

function isOpen(root: HTMLElement, group: string): boolean {
  const body = root.querySelector<HTMLElement>(
    `.fields-panel__group[data-group="${group}"] .fields-panel__body`,
  );
  return body !== null && !body.hidden;
}

beforeAll(async () => {
  const instance = await initAppI18n();
  await instance.changeLanguage("en");
});

afterAll(() => {
  window.localStorage.clear();
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("renderFieldsPanel, groups and names", () => {
  it("groups the keys by the part of the element, the position first, unknown keys last", () => {
    const root = render();

    expect(groups(root)).toEqual([
      "position",
      "bg0",
      "trailing",
      "front",
      "value",
      "other",
    ]);
  });

  it("opens the first group and folds the others, and keeps what the person opens", () => {
    const view: FieldsPanelView = { opened: null };
    const root = render({ view });
    expect(isOpen(root, "position")).toBe(true);
    expect(isOpen(root, "bg0")).toBe(false);

    root
      .querySelector(".fields-panel__group[data-group='bg0'] wuik-list-row")
      ?.shadowRoot?.querySelector("button")
      ?.click();
    expect(isOpen(root, "bg0")).toBe(true);

    const again = render({ view });
    expect(isOpen(again, "bg0")).toBe(true);
    expect(isOpen(again, "position")).toBe(true);
  });

  it("makes each group's heading a heading of the page, with how many keys it holds", () => {
    const root = render();
    const heading = root.querySelector(
      ".fields-panel__group[data-group='position'] wuik-list-row",
    );

    expect(heading?.getAttribute("heading-level")).toBe("3");
    expect(heading?.hasAttribute("expandable")).toBe(true);
    expect(heading?.querySelector("wuik-tag")?.textContent).toBe("1");
  });

  it("names a field in words and writes its key under the name", () => {
    const root = render();

    const scale = field(root, "p1.bg0.scale");
    expect(scale.querySelector(".field__name")?.textContent).toBe("Scale");
    expect(scale.querySelector(".field__key")?.textContent).toBe(
      "p1.bg0.scale",
    );
    expect(scale.querySelector(".field__help")?.textContent).toContain(
      "1, 1 by default",
    );
  });

  it("makes each field a group named by its words and its key, so a box named x or y has its context", () => {
    const root = render();

    const pos = field(root, "p1.pos");
    expect(pos.getAttribute("role")).toBe("group");
    expect(pos.getAttribute("aria-label")).toBe("Position (p1.pos)");
    expect(field(root, "p1.mystery").getAttribute("aria-label")).toBe(
      "p1.mystery",
    );
  });

  it("keeps a key the library does not read editable under its own name, in its own group", () => {
    const onEntryChange = vi.fn();
    const root = render({ onEntryChange });

    const other = field(root, "p1.mystery");
    expect(other.querySelector(".field__name")?.textContent).toBe("p1.mystery");
    change(other.querySelector("wuik-text-input") as HTMLElement, "y");
    expect(onEntryChange).toHaveBeenCalledExactlyOnceWith(2, 6, "x", "y");
  });

  it("shows only the entries of the element's player and the ones every player shares", () => {
    const root = render({ player: 2 });

    expect(groups(root)).toEqual(["position", "trailing"]);
    expect(field(root, "p2.pos")).toBeDefined();
  });

  it("shows every entry when the element is not split by player", () => {
    const root = render({ player: null });
    expect(root.querySelectorAll(".fields-panel__field")).toHaveLength(9);
  });

  it("says the element has no properties for a section with no entry", () => {
    const source: LifebarDocument = {
      sections: [{ name: "Empty", line: 1, entries: [] }],
    };
    const root = render({ document: source, sectionIndex: 0, player: null });

    expect(root.querySelector("wuik-empty-state")?.textContent).toBe(
      "This element has no properties.",
    );
  });
});

describe("renderFieldsPanel, a control for each kind", () => {
  it("writes a position as two numbers and changes only the one that was changed, keeping the author's form", () => {
    const onEntryChange = vi.fn();
    const source = lifebar();
    const root = render({ document: source, onEntryChange });

    const pair = pairOf(root, "p1.pos");
    expect(pair.getAttribute("label")).toBe("Position");
    expect(pair.getAttribute("first")).toBe("10");
    expect(pair.getAttribute("second")).toBe("20");
    expect(pair.getAttribute("first-label")).toBe("x");
    changePair(pair, "10", "25");

    expect(source.sections[2].entries[0].value).toBe("10, 25");
    expect(onEntryChange).toHaveBeenCalledExactlyOnceWith(
      2,
      0,
      "10, 20",
      "10, 25",
    );
  });

  it("keeps the spaces of a scale written without any", () => {
    const source = lifebar();
    const root = render({ document: source });
    root
      .querySelector(".fields-panel__group[data-group='bg0'] wuik-list-row")
      ?.shadowRoot?.querySelector("button")
      ?.click();

    changePair(pairOf(root, "p1.bg0.scale"), "0.5", "0.6");

    expect(source.sections[2].entries[2].value).toBe("0.5,0.6");
  });

  it("says what is expected when a number is not one, and clears it once fixed", () => {
    const source = lifebar();
    const root = render({ document: source });

    changePair(pairOf(root, "p1.pos"), "ten", "20");
    expect(field(root, "p1.pos").getAttribute("error")).toBe(
      "Write 2 whole number(s) at most, separated by commas.",
    );
    changePair(pairOf(root, "p1.pos"), "11", "20");
    expect(field(root, "p1.pos").hasAttribute("error")).toBe(false);
  });

  it("shows a flag as a switch and commits 1 or 0", () => {
    const onEntryChange = vi.fn();
    const root = render({ player: 2, onEntryChange });

    const control = field(root, "mid.freeze").querySelector("wuik-switch");
    expect(control?.hasAttribute("checked")).toBe(true);
    control?.dispatchEvent(
      new CustomEvent("wuik-change", {
        detail: { checked: false },
        bubbles: true,
      }),
    );

    expect(onEntryChange).toHaveBeenCalledExactlyOnceWith(2, 8, "1", "0");
  });

  it("shows a facing as a choice between 1 and -1", () => {
    const root = render();
    const select = field(root, "p1.front.facing").querySelector("wuik-select");
    expect(select?.getAttribute("value")).toBe("-1");
  });

  it("offers to make an action the file lacks, for the number the key names, and not one it has", () => {
    const onMakeAction = vi.fn();
    const root = render({ onMakeAction });
    const make = () =>
      field(root, "p1.front.anim").querySelector<HTMLElement>(
        "[data-action='make-action']",
      );
    expect(make()?.hidden).toBe(true);

    change(
      field(root, "p1.front.anim").querySelector(
        "wuik-text-input",
      ) as HTMLElement,
      "41",
    );
    expect(make()?.hidden).toBe(false);
    make()?.click();

    expect(onMakeAction).toHaveBeenCalledExactlyOnceWith(41);
  });

  it("looks for the action of an animation number, and says whether the file holds it", () => {
    const source = lifebar();
    const root = render({ document: source });

    const status = () =>
      field(root, "p1.front.anim").querySelector(".field__anim-status");
    expect(status()?.textContent).toBe("Action 40 is in this file.");
    const input = field(root, "p1.front.anim").querySelector(
      "wuik-text-input",
    ) as HTMLElement;
    change(input, "41");
    expect(status()?.textContent).toBe(
      "Action 41 is not in this file: nothing is drawn.",
    );
  });

  it("chooses a font among the lifebar's own, with its bank, alignment and colour", () => {
    const onEntryChange = vi.fn();
    const source = lifebar();
    const root = render({ document: source, onEntryChange });
    const font = field(root, "p1.value.font");

    const select = font.querySelector("wuik-select") as HTMLElement;
    expect(
      Array.from(select.querySelectorAll("option"), (o) => [
        o.value,
        o.textContent,
      ]),
    ).toEqual([
      ["1", "1: font/num.fnt"],
      ["2", "2: font/name.fnt"],
    ]);
    expect(select.getAttribute("value")).toBe("2");

    change(select, "1");
    expect(source.sections[2].entries[5].value).toBe("1,0,1,255,0,0,200");

    const colour = font.querySelector("wuik-color-picker") as HTMLElement;
    expect(colour.getAttribute("value")).toBe("#ff0000");
    change(colour, "#00ff10");
    expect(source.sections[2].entries[5].value).toBe("1,0,1,0,255,16,200");
  });

  it("opens the font picker on the field's font, and commits the font it picks, the rest of the value kept", () => {
    const opened: {
      key: string;
      current: number | null;
      onPick(n: number): void;
    }[] = [];
    const source = lifebar();
    const root = render({
      document: source,
      fontPicker: { open: (request) => opened.push(request) },
    });

    field(root, "p1.value.font")
      .querySelector<HTMLElement>("wuik-button[data-action='choose-font']")
      ?.click();
    expect(opened[0].key).toBe("p1.value.font");
    expect(opened[0].current).toBe(2);
    opened[0].onPick(1);

    expect(source.sections[2].entries[5].value).toBe("1,0,1,255,0,0,200");
  });

  it("has no font picker button without a picker", () => {
    const root = render();

    expect(
      field(root, "p1.value.font").querySelector("[data-action='choose-font']"),
    ).toBeNull();
  });

  it("offers a font the lifebar does not hold as it is written, so it is not lost", () => {
    const source = lifebar();
    source.sections[2].entries[5].value = "7,0,1";
    const root = render({ document: source });

    const select = field(root, "p1.value.font").querySelector("wuik-select");
    expect(select?.querySelector("option")?.textContent).toBe(
      "7: not in [Files]",
    );
  });

  it("shows a sprite reference with its thumbnail, its number and size, and a button that opens the picker", () => {
    const picker = stubPicker();
    const root = render({ spritePicker: picker });
    root
      .querySelector(".fields-panel__group[data-group='bg0'] wuik-list-row")
      ?.shadowRoot?.querySelector("button")
      ?.click();

    const sprite = field(root, "p1.bg0.spr");
    expect(sprite.querySelector(".sprite-field__value")?.textContent).toBe(
      "9000, 0 (32×32)",
    );
    expect(picker.thumbnails).toEqual([[9000, 0]]);
    expect(
      sprite
        .querySelector("wuik-button[data-action='choose-sprite']")
        ?.getAttribute("aria-label"),
    ).toBe("Choose a sprite for p1.bg0.spr");
  });

  it("opens the picker on the field's sprite, and commits what it picks as 'group, image', or an empty value for none", () => {
    const onEntryChange = vi.fn();
    const picker = stubPicker();
    const root = render({ onEntryChange, spritePicker: picker });
    const open = () =>
      field(root, "p1.bg0.spr")
        .querySelector<HTMLElement>("wuik-button[data-action='choose-sprite']")
        ?.click();

    open();
    expect(picker.opened[0].current).toEqual({ group: 9000, image: 0 });
    picker.opened[0].onPick({ group: 9000, image: 1 });
    expect(onEntryChange).toHaveBeenLastCalledWith(2, 1, "9000, 0", "9000, 1");

    open();
    picker.opened[1].onPick(null);
    expect(onEntryChange).toHaveBeenLastCalledWith(2, 1, "9000, 1", "");
  });

  it("says next to a sprite field that the reference names no sprite of the sheet", () => {
    const source = lifebar();
    source.sections[2].entries[1].value = "9000, 7";
    const root = render({ document: source });

    expect(field(root, "p1.bg0.spr").getAttribute("error")).toBe(
      '"p1.bg0.spr" does not match any sprite in the loaded sheet: Ikemen GO draws nothing for it and carries on.',
    );
  });

  it("shows a sprite reference as a disabled text with a hint while no sheet is loaded", () => {
    const root = render({ spriteGroups: null });

    const locked = field(root, "p1.bg0.spr").querySelector("wuik-text-input");
    expect(locked?.hasAttribute("disabled")).toBe(true);
    expect(locked?.getAttribute("hint")).toBe(
      "Load a sprite sheet to assign a sprite here.",
    );
  });

  it("says that a value with a semicolon cannot be saved, once it is committed", () => {
    const root = render({ player: 1 });
    const other = field(root, "p1.mystery").querySelector(
      "wuik-text-input",
    ) as HTMLElement;

    change(other, "1;2");

    expect(field(root, "p1.mystery").getAttribute("error")).toBe(
      '"p1.mystery" contains a ";", which this file format can\'t store in a value.',
    );
  });
});

describe("renderFieldsPanel, add and remove a line", () => {
  it("offers, on a group, the keys the library reads there that the file lacks, with where they start", () => {
    const root = render({ onAddEntry: vi.fn() });
    const select = root.querySelector(
      ".fields-panel__group[data-group='bg0'] wuik-select[data-action='add-entry']",
    );

    const options = Array.from(
      select?.querySelectorAll("option") ?? [],
      (o) => o.textContent,
    );
    expect(options[0]).toBe("Add…");
    expect(options).toContain("Offset (starts at 0,0)");
    expect(options).not.toContain("Sprite (starts at 0, 0)");
    expect(options).not.toContain("Scale (starts at 1,1)");
    expect(options).toContain("Window (starts at 0,0,320,240)");
  });

  it("asks for the line written with the owner and the part, after its neighbours", () => {
    const onAddEntry = vi.fn();
    const root = render({ onAddEntry });
    const select = root.querySelector(
      ".fields-panel__group[data-group='bg0'] wuik-select[data-action='add-entry']",
    ) as HTMLElement;

    change(select, "p1.bg0.offset");

    expect(onAddEntry).toHaveBeenCalledExactlyOnceWith(
      2,
      3,
      "p1.bg0.offset",
      "0,0",
    );
  });

  it("adds a key of the section's own for a group with none of the part's, with the section's shared keys unprefixed", () => {
    const onAddEntry = vi.fn();
    const root = render({ player: 2, onAddEntry });
    const select = root.querySelector(
      ".fields-panel__group[data-group='trailing'] wuik-select[data-action='add-entry']",
    ) as HTMLElement;

    change(select, "mid.delay");

    expect(onAddEntry).toHaveBeenCalledExactlyOnceWith(2, 9, "mid.delay", "30");
  });

  it("offers the parts the element lacks at the end of the panel, and adds the key that creates one after its neighbours", () => {
    const onAddEntry = vi.fn();
    const root = render({ onAddEntry });
    const choice = root.querySelector<HTMLElement>(
      "wuik-select[data-action='add-part']",
    );

    const offered = Array.from(
      choice?.querySelectorAll("option") ?? [],
      (o) => o.value,
    );
    expect(offered[0]).toBe("");
    expect(offered).toContain("p1.mid.spr");
    expect(offered).toContain("p1.top.spr");
    // The element has a background 0 and a front already.
    expect(offered).not.toContain("p1.bg0.spr");
    expect(offered).not.toContain("p1.front.spr");

    choice?.dispatchEvent(
      new CustomEvent("wuik-change", {
        detail: { value: "p1.top.spr" },
        bubbles: true,
      }),
    );

    expect(onAddEntry).toHaveBeenCalledOnce();
    const [sectionIndex, , key, value] = onAddEntry.mock.calls[0];
    expect([sectionIndex, key, value]).toEqual([2, "p1.top.spr", ""]);
  });

  it("starts a part of the second player's element facing the other way, so it is drawn inwards from its position", () => {
    const onAddEntry = vi.fn();
    const root = render({ player: 2, onAddEntry });

    root.querySelector("wuik-select[data-action='add-part']")?.dispatchEvent(
      new CustomEvent("wuik-change", {
        detail: { value: "p2.top.spr" },
        bubbles: true,
      }),
    );

    expect(
      onAddEntry.mock.calls.map(([, at, key, value]) => [key, value, at]),
    ).toEqual([
      ["p2.top.spr", "", expect.any(Number)],
      ["p2.top.facing", "-1", expect.any(Number)],
    ]);
    expect(onAddEntry.mock.calls[1][1]).toBe(onAddEntry.mock.calls[0][1] + 1);
  });

  it("offers to do the same for player 2 only while player 2 lacks keys, and runs it", () => {
    const run = vi.fn();
    const none = render({ copyToPlayerTwo: { missing: 0, run } });
    expect(none.querySelector("[data-action='copy-player-two']")).toBeNull();

    const some = render({ copyToPlayerTwo: { missing: 3, run } });
    const button = some.querySelector<HTMLElement>(
      "[data-action='copy-player-two']",
    );
    expect(button?.textContent).toBe("Do the same for player 2");
    button?.click();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("names a part by its words in the choice, and offers none without a way to add", () => {
    const root = render({ onAddEntry: vi.fn() });
    const names = Array.from(
      root.querySelectorAll("wuik-select[data-action='add-part'] option"),
      (o) => o.textContent,
    );
    expect(names).toContain("Top layer");
    expect(names).toContain("Trailing bar");
    expect(render().querySelector("[data-action='add-part']")).toBeNull();
  });

  it("removes the line of a field, asking for its place", () => {
    const onRemoveEntry = vi.fn();
    const root = render({ onRemoveEntry });

    field(root, "p1.front.facing")
      .querySelector<HTMLElement>("wuik-button[data-action='remove-entry']")
      ?.click();

    expect(onRemoveEntry).toHaveBeenCalledExactlyOnceWith(2, 4);
  });

  it("offers neither without the means to do them, and none for the keys it does not know", () => {
    const root = render();

    expect(
      root.querySelector("wuik-select[data-action='add-entry']"),
    ).toBeNull();
    expect(
      root.querySelector("wuik-button[data-action='remove-entry']"),
    ).toBeNull();
    const withMeans = render({ onAddEntry: vi.fn() });
    expect(
      withMeans.querySelector(
        ".fields-panel__group[data-group='other'] wuik-select",
      ),
    ).toBeNull();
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
            { key: "team1.counter.font", value: "ten", line: 5 },
            { key: "team2.pos", value: "309,98", line: 6 },
            { key: "format.decimal.places", value: "0", line: 7 },
          ],
        },
      ],
    };
  }

  it("groups the shakes apart and explains what a text takes", () => {
    const root = render({
      document: combo(),
      sectionIndex: 0,
      player: 1,
      team: true,
    });

    expect(groups(root)).toEqual([
      "position",
      "counter",
      "counter.shake",
      "text",
      "format",
    ]);
    expect(
      field(root, "team1.text.text").querySelector(".field__help")?.textContent,
    ).toBe(
      "%i is the hits, %d the damage, %p its share of the life; \\n starts a new line.",
    );
  });

  it("says what is wrong with a font written as the library would not read it", () => {
    const root = render({
      document: combo(),
      sectionIndex: 0,
      player: 1,
      team: true,
    });

    expect(field(root, "team1.counter.font").getAttribute("error")).toBe(
      "Write 7 whole number(s) at most, separated by commas.",
    );
  });

  it("adds a team half's key with the team's prefix", () => {
    const onAddEntry = vi.fn();
    const root = render({
      document: combo(),
      sectionIndex: 0,
      player: 1,
      team: true,
      onAddEntry,
    });
    const select = root.querySelector(
      ".fields-panel__group[data-group='position'] wuik-select[data-action='add-entry']",
    ) as HTMLElement;

    change(select, "team1.start.x");

    expect(onAddEntry).toHaveBeenCalledExactlyOnceWith(
      0,
      1,
      "team1.start.x",
      "0",
    );
  });
});
