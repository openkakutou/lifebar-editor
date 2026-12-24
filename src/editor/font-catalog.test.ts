import { describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { ViewFileProblem, ViewFont } from "../wasm/lifebar-bridge.ts";
import {
  fontInsertion,
  fontNumberOf,
  readFontCatalog,
  relativeFontPath,
  sampleTextsOf,
} from "./font-catalog.ts";

function document(): LifebarDocument {
  return {
    sections: [
      { name: "Info", line: 1, entries: [] },
      {
        name: "Files",
        line: 2,
        entries: [
          { key: "sff", value: "fight.sff", line: 3 },
          { key: "font1", value: "font/num.fnt", line: 4 },
          { key: "font2", value: "font/combo.def", line: 5 },
          { key: "font3", value: "font/gone.fnt", line: 6 },
          { key: "font4", value: "font/title.ttf", line: 7 },
          { key: "font9", value: "font/unused.fnt", line: 8 },
        ],
      },
      {
        name: "Lifebar",
        line: 9,
        entries: [
          { key: "p1.name.font", value: "1,0,1", line: 10 },
          { key: "p2.name.font", value: "1, 0, -1", line: 11 },
          { key: "p1.pos", value: "1,1", line: 12 },
        ],
      },
      {
        name: "Combo",
        line: 13,
        entries: [
          { key: "team1.counter.font", value: "2,0,1", line: 14 },
          { key: "team1.text.font", value: "2,0,1", line: 15 },
          { key: "team1.text.text", value: "%i HITS!\\n%d", line: 16 },
          { key: "team1.counter.text", value: "", line: 17 },
          { key: "other.font", value: "x", line: 18 },
        ],
      },
    ],
  };
}

const num: ViewFont = {
  number: 1,
  size: [9, 13],
  spacing: [0, 0],
  offset: [0, 0],
  banks: 2,
  spriteBanks: false,
  glyphs: 12,
};
const combo: ViewFont = { ...num, number: 2, banks: 1, glyphs: 40 };
const gone: ViewFileProblem = {
  key: "font3",
  name: "font/gone.fnt",
  error: "file not found",
  refusesLifebar: false,
};

describe("readFontCatalog", () => {
  const catalog = () => readFontCatalog(document(), [gone], [num, combo]);

  it("lists the fonts of [Files] by number with their file, even one no key uses", () => {
    expect(catalog().map((font) => [font.number, font.file])).toEqual([
      [1, "font/num.fnt"],
      [2, "font/combo.def"],
      [3, "font/gone.fnt"],
      [4, "font/title.ttf"],
      [9, "font/unused.fnt"],
    ]);
  });

  it("says which are drawn, which were not found, and which have no glyphs to draw", () => {
    const states = catalog().map((font) => [font.number, font.state]);
    expect(states).toEqual([
      [1, "drawn"],
      [2, "drawn"],
      [3, "missing"],
      [4, "truetype"],
      [9, "notDrawn"],
    ]);
    expect(catalog()[2].problem).toBe("file not found");
  });

  it("tells a font Ikemen GO ships (its font folder) from one missing beside the lifebar", () => {
    const own: LifebarDocument = {
      sections: [
        {
          name: "Files",
          line: 1,
          entries: [
            { key: "font1", value: "font/default-3x5-bold.def", line: 2 },
            { key: "font2", value: "font/default-3x5-bold.fnt", line: 3 },
          ],
        },
      ],
    };
    const problems: ViewFileProblem[] = [
      {
        key: "font1",
        name: "font/default-3x5-bold.def",
        error: "file not found",
        refusesLifebar: false,
      },
      {
        key: "font2",
        name: "font/default-3x5-bold.fnt",
        error: "file not found",
        refusesLifebar: false,
      },
    ];
    expect(
      readFontCatalog(own, problems, []).map((font) => font.state),
    ).toEqual(["engine", "missing"]);
  });

  it("tells a TrueType font reached through its .def from a bare TrueType file, and keeps the file the sample is drawn from", () => {
    const named: LifebarDocument = {
      sections: [
        {
          name: "Files",
          line: 1,
          entries: [
            { key: "font1", value: "font/noto.def", line: 2 },
            { key: "font2", value: "font/noto.ttf", line: 3 },
          ],
        },
      ],
    };
    const found = readFontCatalog(
      named,
      [],
      [],
      new Map([["font/noto.def", "font/NotoSans.ttf"]]),
    );
    expect(found.map((font) => [font.state, font.trueTypeFile])).toEqual([
      ["truetypeDef", "font/NotoSans.ttf"],
      ["truetype", null],
    ]);
  });

  it("says a font the library draws in place of the game's own is a stand-in", () => {
    const own: LifebarDocument = {
      sections: [
        {
          name: "Files",
          line: 1,
          entries: [{ key: "font1", value: "font/default-3x5.def", line: 2 }],
        },
      ],
    };
    const standIn: ViewFont = { ...num, number: 1, standIn: true };
    expect(
      readFontCatalog(own, [], [standIn]).map((font) => font.state),
    ).toEqual(["standIn"]);
  });

  it("carries what the library says of a drawn font", () => {
    expect(catalog()[0].view).toEqual(num);
    expect(catalog()[2].view).toBeNull();
  });

  it("finds the keys that use a font, by the first number of their value", () => {
    const [one, two, , , nine] = catalog();
    expect(one.uses.map((use) => [use.section, use.key])).toEqual([
      ["Lifebar", "p1.name.font"],
      ["Lifebar", "p2.name.font"],
    ]);
    expect(two.uses.map((use) => use.key)).toEqual([
      "team1.counter.font",
      "team1.text.font",
    ]);
    expect(nine.uses).toEqual([]);
  });

  it("is empty for a lifebar with no [Files]", () => {
    expect(readFontCatalog({ sections: [] }, [], [])).toEqual([]);
  });
});

describe("fontNumberOf", () => {
  it("reads the number a font key names, and nothing for a value that is not one", () => {
    expect(fontNumberOf("3,0, 1")).toBe(3);
    expect(fontNumberOf(" 12 ")).toBe(12);
    expect(fontNumberOf("x")).toBeNull();
    expect(fontNumberOf("")).toBeNull();
  });
});

describe("sampleTextsOf", () => {
  it("is the standard text, then the text of each element that uses the font, counts filled in", () => {
    const font = readFontCatalog(document(), [gone], [num, combo])[1];

    expect(sampleTextsOf(font, document())).toEqual([
      "0123456789 ROUND FIGHT!",
      "6 HITS! 123",
    ]);
  });

  it("is only the standard text for a font no element uses", () => {
    const font = readFontCatalog(document(), [gone], [num, combo])[4];

    expect(sampleTextsOf(font, document())).toEqual([
      "0123456789 ROUND FIGHT!",
    ]);
  });
});

describe("fontInsertion", () => {
  it("is the next free number after the highest, written after the last fontN line of [Files]", () => {
    expect(fontInsertion(document())).toEqual({
      sectionIndex: 1,
      at: 6,
      key: "font10",
    });
  });

  it("is font1 at the end of [Files] when it holds no font", () => {
    const source: LifebarDocument = {
      sections: [
        {
          name: "Files",
          line: 1,
          entries: [{ key: "sff", value: "a.sff", line: 2 }],
        },
      ],
    };

    expect(fontInsertion(source)).toEqual({
      sectionIndex: 0,
      at: 1,
      key: "font1",
    });
  });

  it("is nothing for a lifebar with no [Files]", () => {
    expect(fontInsertion({ sections: [] })).toBeNull();
  });
});

describe("relativeFontPath", () => {
  it("is the path from the lifebar's folder when the file is under it, the path as it is otherwise", () => {
    expect(relativeFontPath("data/fight.def", "data/font/a.fnt")).toBe(
      "font/a.fnt",
    );
    expect(relativeFontPath("fight.def", "font/a.fnt")).toBe("font/a.fnt");
    expect(relativeFontPath("data/fight.def", "other/a.fnt")).toBe(
      "other/a.fnt",
    );
  });
});
