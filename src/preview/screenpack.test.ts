import { describe, expect, it } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  SCREENPACK_SIZES,
  lifebarNamesItsSize,
  screenpackSizeFromFolder,
} from "./screenpack.ts";

const texts: Record<string, string> = {
  "data/system.def": "[Info]\nname = x\nlocalcoord = 1280,720\n",
  "system.def": "[Info]\nlocalcoord = 640, 480 ; the pack\n",
  "other/system.def": "[Info]\nlocalcoord = 320,240\n",
  "nosize/system.def": "[Info]\nname = nothing\n",
};
const textOf = (path: string) => texts[path] ?? null;

describe("screenpackSizeFromFolder", () => {
  it("reads the size from the system.def next to the lifebar, else from its parent folders", () => {
    expect(
      screenpackSizeFromFolder("data/fight.def", Object.keys(texts), textOf),
    ).toEqual({ size: [1280, 720], file: "data/system.def" });
    expect(
      screenpackSizeFromFolder(
        "data/sub/fight.def",
        Object.keys(texts),
        textOf,
      ),
    ).toEqual({ size: [1280, 720], file: "data/system.def" });
    expect(
      screenpackSizeFromFolder(
        "fight.def",
        ["system.def", "data/system.def"],
        textOf,
      ),
    ).toEqual({ size: [640, 480], file: "system.def" });
  });

  it("takes any system.def of the folder when none is on the lifebar's path, the shallowest first", () => {
    expect(
      screenpackSizeFromFolder(
        "lifebar/fight.def",
        ["other/system.def", "data/system.def"],
        textOf,
      ),
    ).toEqual({ size: [1280, 720], file: "data/system.def" });
  });

  it("is nothing when no system.def says a size", () => {
    expect(screenpackSizeFromFolder("fight.def", [], textOf)).toBeNull();
    expect(
      screenpackSizeFromFolder(
        "nosize/fight.def",
        ["nosize/system.def"],
        textOf,
      ),
    ).toBeNull();
    expect(
      screenpackSizeFromFolder("fight.def", ["system.def"], () => null),
    ).toBeNull();
  });
});

describe("lifebarNamesItsSize", () => {
  const doc = (info: { key: string; value: string }[]): LifebarDocument => ({
    sections: [
      {
        name: "Info",
        line: 1,
        entries: info.map((e, i) => ({ ...e, line: 2 + i })),
      },
    ],
  });

  it("is true when [Info] has a localcoord, whatever its case", () => {
    expect(
      lifebarNamesItsSize(doc([{ key: "LocalCoord", value: "320,240" }])),
    ).toBe(true);
  });

  it("is false with no [Info], or none of a localcoord there", () => {
    expect(lifebarNamesItsSize({ sections: [] })).toBe(false);
    expect(lifebarNamesItsSize(doc([{ key: "name", value: "x" }]))).toBe(false);
  });
});

describe("SCREENPACK_SIZES", () => {
  it("offers the sizes a screenpack is made for, the engine's default first", () => {
    expect(SCREENPACK_SIZES[0]).toEqual([320, 240]);
    expect(SCREENPACK_SIZES).toContainEqual([1280, 720]);
  });
});
