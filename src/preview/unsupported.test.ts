import { describe, expect, it } from "vitest";
import { findUnsupported } from "./unsupported.ts";

const none = () => null;

describe("findUnsupported", () => {
  it("is empty for a lifebar that asks for nothing the viewer cannot draw", () => {
    const def = "[Lifebar]\np1.pos = 8,8\np1.front.spr = 2,0\n";
    expect(findUnsupported(def, none)).toEqual([]);
  });

  it("does not name a tint, a slant or a blend: the library composes them now", () => {
    const def = [
      "[Lifebar]",
      "p1.front.palfx.add = 10,10,10",
      "p1.front.xshear = 0.3",
      "[Begin Action 10]",
      "0,0, 0,0, 5, , A",
    ].join("\n");
    expect(findUnsupported(def, none)).toEqual([]);
  });

  it("names a rotated or projected element by its angle or projection key, with its line", () => {
    const def =
      "[Powerbar]\np1.front.angle = 20\n[Time]\nprojection = perspective\nxangle = 5\n";
    expect(findUnsupported(def, none)).toEqual([
      {
        kind: "rotation",
        count: 3,
        where: [
          { section: "Powerbar", line: 2 },
          { section: "Time", line: 4 },
          { section: "Time", line: 5 },
        ],
      },
    ]);
  });

  it("names a TrueType font whether the file names the font or its definition does", () => {
    const def =
      "[Files]\nfont1 = font/big.ttf\nfont2 = font/name.def\nfont3 = font/num.fnt\n";
    const texts: Record<string, string> = {
      "name.def": "[FNT Def]\nType = truetype\nFile = x.ttf",
      "num.fnt": "binary",
    };
    const found = findUnsupported(def, (name) => texts[name] ?? null);
    expect(found).toEqual([
      {
        kind: "truetype",
        count: 2,
        where: [
          { section: "Files", line: 2 },
          { section: "Files", line: 3 },
        ],
      },
    ]);
  });
});
