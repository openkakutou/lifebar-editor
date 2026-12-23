import { describe, expect, it } from "vitest";
import type { GatheredFile } from "../input/folder-entries.ts";
import { readFileAsBytes } from "../input/sprite-sheet-folder-input.ts";
import { collectViewFiles } from "./view-files.ts";

function gathered(relativePath: string, content = relativePath): GatheredFile {
  const name = relativePath.split("/").pop() ?? relativePath;
  return { file: new File([content], name), relativePath };
}

const readBytes = readFileAsBytes;

describe("collectViewFiles", () => {
  it("reads the lifebar's text, sheets, fonts and animations by path, and leaves sounds and the rest", async () => {
    const files = [
      gathered("GMS/fight.def"),
      gathered("GMS/fight.sff"),
      gathered("GMS/fight.snd"),
      gathered("GMS/sff/fx.SFF"),
      gathered("GMS/readme.txt"),
      gathered("GMS/fx.air"),
      gathered("GMS/big.ttf"),
    ];
    const collected = await collectViewFiles(files, "GMS/fight.def", readBytes);
    expect(Object.keys(collected.files).sort()).toEqual([
      "GMS/big.ttf",
      "GMS/fight.def",
      "GMS/fight.sff",
      "GMS/fx.air",
      "GMS/sff/fx.SFF",
    ]);
    expect(collected.defPath).toBe("GMS/fight.def");
  });

  it("also offers a font of a font folder next to the lifebar file, where Ikemen GO looks for it", async () => {
    const files = [
      gathered("data/fight.def"),
      gathered("font/jg.fnt", "font-bytes"),
      gathered("data/num.fnt", "own"),
      gathered("font/num.fnt", "other"),
    ];
    const collected = await collectViewFiles(
      files,
      "data/fight.def",
      readBytes,
    );
    expect(Object.keys(collected.files).sort()).toEqual([
      "data/fight.def",
      "data/jg.fnt",
      "data/num.fnt",
      "font/jg.fnt",
      "font/num.fnt",
    ]);
    expect(new TextDecoder().decode(collected.files["data/num.fnt"])).toBe(
      "own",
    );
  });

  it("gives the text of a definition by its file name", async () => {
    const files = [
      gathered("a/fight.def", "[Files]"),
      gathered("a/f/name.def", "Type = truetype"),
    ];
    const collected = await collectViewFiles(files, "a/fight.def", readBytes);
    expect(collected.textOf("name.def")).toBe("Type = truetype");
    expect(collected.textOf("fight.def")).toBe("[Files]");
    expect(collected.textOf("missing.def")).toBeNull();
  });

  it("returns what could be read and the names of the files that could not", async () => {
    const files = [gathered("a/fight.def"), gathered("a/bad.sff")];
    const collected = await collectViewFiles(
      files,
      "a/fight.def",
      async (file) => {
        if (file.name === "bad.sff") throw new Error("denied");
        return readBytes(file);
      },
    );
    expect(Object.keys(collected.files)).toEqual(["a/fight.def"]);
    expect(collected.unreadable).toEqual(["a/bad.sff"]);
  });
});
