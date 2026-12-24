import { afterAll, beforeAll, describe, expect, it } from "vitest";
import en from "../i18n/en.json";
import fr from "../i18n/fr.json";
import { initAppI18n } from "../i18n/i18n.ts";
import {
  addableAttrs,
  addableParts,
  addableScalars,
  describeKey,
  groupRank,
  isSharedKey,
  schemaIds,
  sectionId,
  valueProblem,
} from "./key-schema.ts";

describe("sectionId", () => {
  it("is the section's name without a team mode, spaces or case", () => {
    expect(sectionId("Simul_3P Lifebar")).toBe("lifebar");
    expect(sectionId(" WinIcon ")).toBe("winicon");
    expect(sectionId("Turns Name")).toBe("name");
  });
});

describe("describeKey, the keys of an element", () => {
  it("reads the owner, the part and the attribute of a key of a bar", () => {
    const info = describeKey("Lifebar", "p1.bg1.offset");
    expect(info).toMatchObject({ owner: "p1", group: "bg1", attr: "offset" });
    expect(info?.control).toMatchObject({
      kind: "numbers",
      count: 2,
      integer: false,
      names: ["x", "y"],
    });
  });

  it("reads a key that belongs to no player", () => {
    expect(describeKey("Time", "counter.font")).toMatchObject({
      owner: null,
      group: "counter",
      attr: "font",
      control: { kind: "font" },
    });
  });

  it("reads a team's key and a selector's", () => {
    expect(describeKey("Combo", "team2.text.text")).toMatchObject({
      owner: "team2",
      group: "text",
      attr: "text",
      control: { kind: "text" },
    });
    expect(describeKey("Lifebar", "p*.front.spr")).toMatchObject({
      owner: "p*",
      group: "front",
      attr: "spr",
      control: { kind: "sprite" },
    });
    expect(describeKey("Lifebar", "p1|p3.front.spr")?.owner).toBe("p1|p3");
  });

  it("types each kind of value", () => {
    expect(describeKey("Lifebar", "p1.front.facing")?.control).toEqual({
      kind: "sign",
    });
    expect(describeKey("Lifebar", "p1.front.anim")?.control).toEqual({
      kind: "anim",
    });
    expect(describeKey("Lifebar", "p1.front.layerno")?.control).toMatchObject({
      kind: "numbers",
      integer: true,
      count: 1,
    });
    expect(describeKey("Lifebar", "p1.front.window")?.control).toMatchObject({
      count: 4,
      integer: true,
    });
    expect(describeKey("Lifebar", "p1.front.palfx.add")?.control).toMatchObject(
      { count: 3, names: ["r", "g", "b"] },
    );
    expect(describeKey("Lifebar", "p1.front.palfx.invertall")?.control).toEqual(
      { kind: "flag" },
    );
  });

  it("reads the variants of a part by the amount they start at", () => {
    expect(describeKey("Lifebar", "p1.front25.spr")).toMatchObject({
      group: "front25",
      attr: "spr",
    });
    expect(describeKey("Lifebar", "p1.red50.anim")).toMatchObject({
      group: "red50",
    });
    expect(describeKey("Powerbar", "p1.counter5.font")).toMatchObject({
      group: "counter5",
      control: { kind: "font" },
    });
    expect(describeKey("Powerbar", "p1.value1000.text")).toMatchObject({
      group: "value1000",
    });
    expect(describeKey("Powerbar", "p1.bg0max.spr")).toMatchObject({
      group: "bg0max",
    });
  });

  it("reads a nested teammate part", () => {
    expect(describeKey("Face", "p1.teammate.bg0.spr")).toMatchObject({
      group: "teammate.bg0",
    });
    expect(describeKey("Face", "p1.teammate.face.offset")).toMatchObject({
      group: "teammate.face",
    });
  });

  it("reads the calls of [Round], an element and a text with a sound and a time", () => {
    expect(describeKey("Round", "round1.text")).toMatchObject({
      group: "round1",
      attr: "text",
    });
    expect(describeKey("Round", "round.default.anim")).toMatchObject({
      group: "round.default",
      attr: "anim",
    });
    expect(describeKey("Round", "fight.snd")?.control).toMatchObject({
      count: 2,
      names: ["group", "number"],
    });
    expect(describeKey("Round", "ko.displaytime")).toMatchObject({
      group: "ko",
      attr: "displaytime",
    });
  });

  it("does not give a text a sprite, nor an element a font", () => {
    expect(describeKey("Lifebar", "p1.value.spr")).toBeNull();
    expect(describeKey("Lifebar", "p1.front.font")).toBeNull();
    expect(describeKey("Lifebar", "p1.front.snd")).toBeNull();
  });
});

describe("describeKey, the keys of a section as a whole", () => {
  it("knows where a bar sits and its range", () => {
    expect(describeKey("Lifebar", "p1.pos")).toMatchObject({
      owner: "p1",
      group: "position",
      attr: "pos",
      control: { kind: "numbers", count: 2, integer: true },
    });
    expect(describeKey("Lifebar", "p1.range.x")).toMatchObject({
      group: "position",
      attr: "range.x",
    });
  });

  it("knows the trailing life's behaviour and the flags of a bar", () => {
    expect(describeKey("Lifebar", "mid.delay")).toMatchObject({
      group: "trailing",
      attr: "mid.delay",
    });
    expect(describeKey("Lifebar", "mid.freeze")?.control).toEqual({
      kind: "flag",
    });
    expect(describeKey("Powerbar", "p1.levelbars")?.control).toEqual({
      kind: "flag",
    });
  });

  it("knows the times of [Round]", () => {
    expect(describeKey("Round", "over.waittime")).toMatchObject({
      group: "timing",
      control: { kind: "numbers", integer: true },
    });
    expect(describeKey("Round", "slow.speed")?.control).toMatchObject({
      integer: false,
    });
    expect(describeKey("Round", "dko.showdraw")?.control).toEqual({
      kind: "flag",
    });
  });

  it("knows the shakes of the combo, old and new keys", () => {
    expect(describeKey("Combo", "team1.counter.shake")).toMatchObject({
      group: "counter.shake",
      attr: "old.shake",
      control: { kind: "flag" },
    });
    expect(describeKey("Combo", "team1.counter.time")).toMatchObject({
      group: "counter.shake",
      attr: "old.time",
    });
    expect(describeKey("Combo", "team1.text.shake.ampl")).toMatchObject({
      group: "text.shake",
      attr: "shake.ampl",
    });
  });

  it("knows the files and the fonts of [Files], and [Info]", () => {
    expect(describeKey("Files", "sff")).toMatchObject({ group: "files" });
    expect(describeKey("Files", "font3")).toMatchObject({
      group: "files",
      attr: "fontN",
      control: { kind: "text" },
    });
    expect(describeKey("Info", "localcoord")).toMatchObject({
      group: "info",
      control: { count: 2 },
    });
  });
});

describe("describeKey, what it does not know", () => {
  it("returns nothing for a key the library does not read, in any case", () => {
    expect(describeKey("Lifebar", "p1.nonsense")).toBeNull();
    expect(describeKey("Lifebar", "p1.front.speed")).toBeNull();
    expect(describeKey("Lifebar", "nonsense")).toBeNull();
    expect(describeKey("Lifebar", "p1.front25x.spr")).toBeNull();
  });

  it("reads the key whatever its case and spaces", () => {
    expect(describeKey("lifebar", " P1.Front.Spr ")).toMatchObject({
      group: "front",
      attr: "spr",
    });
  });
});

describe("groupRank", () => {
  it("puts the position first, then the parts in the order of the screen, a variant after its part, unknown parts last", () => {
    const order = [
      "position",
      "bg0",
      "front",
      "front25",
      "counter",
      "timing",
      "mystery",
    ];
    const ranks = order.map(groupRank);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    expect(groupRank("mystery")).toBeGreaterThan(groupRank("format"));
  });
});

describe("addableAttrs and addableScalars", () => {
  it("offers an element's attributes and its palette effect", () => {
    const attrs = addableAttrs("bg0").map((entry) => entry.attr);
    expect(attrs).toContain("spr");
    expect(attrs).toContain("window");
    expect(attrs).toContain("palfx.add");
    expect(attrs).not.toContain("font");
  });

  it("offers a text its font and its text rather than a sprite", () => {
    const attrs = addableAttrs("counter").map((entry) => entry.attr);
    expect(attrs).toContain("font");
    expect(attrs).toContain("text");
    expect(attrs).not.toContain("spr");
  });

  it("offers a call its sound and its time too", () => {
    const attrs = addableAttrs("fight", "Round").map((entry) => entry.attr);
    expect(attrs).toEqual(
      expect.arrayContaining(["spr", "font", "snd", "displaytime"]),
    );
  });

  it("offers the shake's keys", () => {
    expect(addableAttrs("text.shake").map((entry) => entry.suffix)).toEqual(
      ["time", "freq", "phase", "ampl", "scale", "dir", "diradd", "decay"].map(
        (name) => `shake.${name}`,
      ),
    );
  });

  it("offers the whole keys of a group of a section, with their defaults", () => {
    const keys = addableScalars("Lifebar", "trailing");
    expect(keys.map((entry) => entry.key)).toEqual([
      "mid.shift",
      "mid.freeze",
      "mid.delay",
      "mid.mult",
      "mid.steps",
    ]);
    expect(keys.find((entry) => entry.key === "mid.delay")?.defaultValue).toBe(
      "30",
    );
    expect(addableScalars("Time", "trailing")).toEqual([]);
  });

  it("offers nothing for a group that is not a part", () => {
    expect(addableAttrs("position")).toEqual([]);
  });
});

describe("the catalogs", () => {
  const ids = schemaIds();
  const words: [string, string][] = [
    ...ids.parts.map((id): [string, string] => ["part", id]),
    ...ids.groups.map((id): [string, string] => ["group", id]),
    ...ids.attrs.map((id): [string, string] => ["attr", id]),
    ...ids.attrs.map((id): [string, string] => ["help", id]),
    ...ids.numbers.map((id): [string, string] => ["number", id]),
  ];
  type Schema = Record<string, Record<string, unknown>>;

  for (const [name, catalog] of [
    ["English", en],
    ["French", fr],
  ] as const) {
    it(`has a word in ${name} for every part, group, attribute, sentence and number the schema names`, () => {
      const schema = (catalog as unknown as { schema: Schema }).schema;
      const missing = words.filter(([kind, id]) => {
        const word = schema[kind]?.[id.replace(/\./g, "_")];
        return typeof word !== "string" || word.trim() === "";
      });
      expect(missing).toEqual([]);
    });
  }
});

describe("the layers of a call", () => {
  beforeAll(async () => {
    const instance = await initAppI18n();
    await instance.changeLanguage("en");
  });

  afterAll(() => {
    window.localStorage.clear();
  });

  it("reads a call's background layers 0 to 31 and its top layer as elements of that call", () => {
    expect(describeKey("Round", "round.default.bg3.spr")).toMatchObject({
      group: "round.default.bg3",
      groupLabel: "Round call: default, background 3",
      control: { kind: "sprite" },
    });
    expect(describeKey("Round", "fight.bg31.anim")).toMatchObject({
      group: "fight.bg31",
      control: { kind: "anim" },
    });
    expect(describeKey("Round", "fight.top.offset")).toMatchObject({
      group: "fight.top",
      groupLabel: "Fight call, over it",
    });
    expect(describeKey("Round", "round.single.bg1.scale")?.groupLabel).toBe(
      "Round call: single, background 1",
    );
    expect(describeKey("Round", "round.final.top.anim")?.groupLabel).toBe(
      "Round call: final, over it",
    );
    expect(describeKey("Round", "round2.bg0.spr")?.groupLabel).toBe(
      "Round 2 call, background 0",
    );
  });

  it("reads the layers of the win call too, and takes no layer past 31, none of a bare round, none outside [Round]", () => {
    expect(describeKey("Round", "p1.win.bg2.spr")?.group).toBe("win.bg2");
    expect(describeKey("Round", "round.default.bg32.spr")).toBeNull();
    expect(describeKey("Round", "round.bg3.spr")).toBeNull();
    expect(describeKey("Face", "ko.bg0.spr")).toBeNull();
    expect(describeKey("Round", "fight.bg0.text")).toBeNull();
  });

  it("offers a layer's own attributes to add, not a call's sound or time", () => {
    const attrs = addableAttrs("fight.bg2", "Round").map((entry) => entry.attr);

    expect(attrs).toContain("spr");
    expect(attrs).toContain("offset");
    expect(attrs).not.toContain("snd");
    expect(attrs).not.toContain("displaytime");
  });
});

describe("addableParts", () => {
  it("lists the parts an element of a section can have, each with the key that makes it exist", () => {
    const lifebar = addableParts("Lifebar").map((part) => part.key);
    expect(lifebar).toEqual(
      expect.arrayContaining(["bg0.spr", "mid.spr", "front.spr", "top.spr"]),
    );
    expect(addableParts("Name").map((part) => part.key)).toContain("name.font");
    expect(addableParts("Time").map((part) => part.key)).toEqual(
      expect.arrayContaining(["counter.font", "bg.spr", "top.spr"]),
    );
    expect(addableParts("Round").map((part) => part.key)).toEqual(
      expect.arrayContaining(["fight.spr", "round.default.spr", "ko.spr"]),
    );
  });

  it("says whether the section's keys take a player or team prefix", () => {
    expect(addableParts("Lifebar")[0].owned).toBe(true);
    expect(addableParts("Time")[0].owned).toBe(false);
    expect(addableParts("Round")[0].owned).toBe(false);
  });

  it("offers nothing for a section it does not know, and every key it offers is one the schema reads", () => {
    expect(addableParts("Nothing")).toEqual([]);
    for (const section of [
      "Lifebar",
      "Powerbar",
      "Face",
      "Name",
      "Time",
      "Combo",
      "Round",
      "WinIcon",
    ]) {
      for (const part of addableParts(section)) {
        const key = part.owned ? `p1.${part.key}` : part.key;
        expect(describeKey(section, key), `${section} ${key}`).not.toBeNull();
      }
    }
  });
});

describe("valueProblem", () => {
  const control = (key: string) => {
    const info = describeKey("Lifebar", key);
    if (info === null) throw new Error(key);
    return info.control;
  };

  it("accepts the numbers the key takes, with spaces, and fewer than its count", () => {
    expect(valueProblem(control("p1.pos"), "10, 95")).toBeNull();
    expect(valueProblem(control("p1.pos"), "10")).toBeNull();
  });

  it("refuses what is not numbers, too many, or a fraction where a whole number is read", () => {
    const pos = control("p1.pos");
    expect(valueProblem(pos, "ten,95")).not.toBeNull();
    expect(valueProblem(pos, "1,2,3")).not.toBeNull();
    expect(valueProblem(pos, "1.5,2")).not.toBeNull();
    expect(valueProblem(pos, "")).not.toBeNull();
  });

  it("takes a fraction where the key reads decimals, and says how many numbers it takes", () => {
    expect(valueProblem(control("p1.front.scale"), "0.5, 0.5")).toBeNull();
    expect(valueProblem(control("p1.front.scale"), "x")).toBe(
      "Write 2 number(s) at most, separated by commas.",
    );
    expect(valueProblem(control("p1.pos"), "x")).toBe(
      "Write 2 whole number(s) at most, separated by commas.",
    );
  });

  it("takes 0 or 1 for a flag, 1 or -1 for a facing, and the font's seven numbers from its first", () => {
    expect(valueProblem({ kind: "flag" }, "1")).toBeNull();
    expect(valueProblem({ kind: "flag" }, "yes")).toBe("Write 0 or 1.");
    expect(valueProblem({ kind: "flag" }, "2")).toBe("Write 0 or 1.");
    expect(valueProblem({ kind: "sign" }, "-1")).toBeNull();
    expect(valueProblem({ kind: "sign" }, "0")).toBe("Write 1 or -1.");
    expect(valueProblem({ kind: "font" }, "2,0,1,255,255,255,255")).toBeNull();
    expect(valueProblem({ kind: "font" }, "2")).toBeNull();
    expect(
      valueProblem({ kind: "font" }, "2,0,1,255,255,255,255,9"),
    ).not.toBeNull();
  });

  it("takes any text", () => {
    expect(valueProblem({ kind: "text" }, "%i HITS!\\n%d")).toBeNull();
  });
});

describe("isSharedKey", () => {
  it("knows the keys the library reads with no owner in front", () => {
    expect(isSharedKey("Lifebar", "mid.delay")).toBe(true);
    expect(isSharedKey("Lifebar", "p1.pos")).toBe(false);
    expect(isSharedKey("Time", "pos")).toBe(true);
    expect(isSharedKey("Round", "over.time")).toBe(true);
    expect(isSharedKey("Face", "pos")).toBe(false);
  });
});
