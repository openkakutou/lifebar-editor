import { beforeEach, describe, expect, it } from "vitest";
import {
  loadFnt,
  resetFntBridgeForTests,
  trueTypeFileOf,
  writeTrueTypeDef,
} from "./fnt-bridge.ts";
import { fntWasmTestOptions } from "./fnt-wasm-test-options.ts";

beforeEach(() => resetFntBridgeForTests());

describe("writeTrueTypeDef", () => {
  it("writes the .def Ikemen GO reads for a TrueType file, and reads it back", async () => {
    const written = await writeTrueTypeDef(
      { file: "NotoSans-Subset.ttf", sizeY: 16 },
      fntWasmTestOptions,
    );
    if (!written.ok) throw new Error(written.error);
    const text = new TextDecoder().decode(written.bytes);
    expect(text).toContain("Type = truetype");
    expect(text).toContain("File = NotoSans-Subset.ttf");
    expect(text).toContain("Size = 0,16");
    expect(trueTypeFileOf(written.bytes)).toBe("NotoSans-Subset.ttf");
  });

  it("says why a file is refused: a name that is no .ttf or .otf", async () => {
    const written = await writeTrueTypeDef(
      { file: "font.woff", sizeY: 16 },
      fntWasmTestOptions,
    );
    expect(written.ok).toBe(false);
    if (!written.ok) expect(written.error).toContain("not a .ttf or .otf");
  });
});

describe("trueTypeFileOf", () => {
  it("is null before the module is loaded, the file of a TrueType .def after, null for a bitmap one", async () => {
    const def = new TextEncoder().encode(
      "[Def]\nType = truetype\nFile = a b.ttf\nSize = 0,8\n",
    );
    expect(trueTypeFileOf(def)).toBeNull();
    await loadFnt(fntWasmTestOptions);
    expect(trueTypeFileOf(def)).toBe("a b.ttf");
    expect(
      trueTypeFileOf(
        new TextEncoder().encode("[Def]\nType = bitmap\nFile = x.sff\n"),
      ),
    ).toBeNull();
  });
});
