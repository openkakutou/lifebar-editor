import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  closeLifebarView,
  composeLifebarView,
  listViewFonts,
  loadSpriteSheet,
  openLifebarView,
  readLifebarDocument,
  readViewGlyph,
  resetLifebarBridgeForTests,
  resolveLoadedSprites,
  resolveSpritePixels,
  sampleViewText,
  writeLifebarDefinition,
} from "./lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "./lifebar-wasm-test-options.ts";

function textBytes(text: string): Uint8Array {
  // Wrapped in `new Uint8Array(...)`: under jsdom, TextEncoder is a Node-realm
  // polyfill whose output fails the module's jsdom-realm `instanceof` checks.
  return new Uint8Array(new TextEncoder().encode(text));
}

function bytesText(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
}

const sffBytes = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "testdata", "v1-basic.sff")),
);
const fixtureBytes = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "testdata", "fight.def")),
);

beforeEach(() => {
  resetLifebarBridgeForTests();
});

describe("readLifebarDocument", () => {
  it("returns every section of a real lifebar with its entries and 1-indexed lines", async () => {
    const result = await readLifebarDocument(
      fixtureBytes,
      lifebarWasmTestOptions,
    );

    expect(result).toEqual({
      ok: true,
      document: {
        sections: [
          {
            name: "P1 Life Bar",
            line: 15,
            entries: [
              { key: "pos", value: "20,20", line: 16 },
              { key: "0.spr", value: "", line: 17 },
              { key: "0.offset", value: "0,0", line: 18 },
            ],
          },
        ],
      },
    });
  });

  it("keeps duplicate sections and duplicate keys as separate ordered items", async () => {
    const result = await readLifebarDocument(
      textBytes("[Round]\npos = 1,1\npos = 2,2\n[Round]\npos = 3,3\n"),
      lifebarWasmTestOptions,
    );

    expect(result).toEqual({
      ok: true,
      document: {
        sections: [
          {
            name: "Round",
            line: 1,
            entries: [
              { key: "pos", value: "1,1", line: 2 },
              { key: "pos", value: "2,2", line: 3 },
            ],
          },
          {
            name: "Round",
            line: 4,
            entries: [{ key: "pos", value: "3,3", line: 5 }],
          },
        ],
      },
    });
  });

  it("loads a file with an unclosed section header, ignoring that header and its keys like Ikemen GO", async () => {
    const result = await readLifebarDocument(
      textBytes("[Files\nsff = fight.sff\n[Round]\npos = 1,1\n"),
      lifebarWasmTestOptions,
    );

    expect(result).toEqual({
      ok: true,
      document: {
        sections: [
          {
            name: "Round",
            line: 3,
            entries: [{ key: "pos", value: "1,1", line: 4 }],
          },
        ],
      },
    });
  });

  it("reads a stray line with a space but no equals sign as a key with an empty value, and skips a lone word", async () => {
    const result = await readLifebarDocument(
      textBytes("[Files]\nnot here\nalone\nsff = fight.sff\n"),
      lifebarWasmTestOptions,
    );

    expect(result).toEqual({
      ok: true,
      document: {
        sections: [
          {
            name: "Files",
            line: 1,
            entries: [
              { key: "not", value: "", line: 2 },
              { key: "sff", value: "fight.sff", line: 4 },
            ],
          },
        ],
      },
    });
  });

  it("rejects when the module cannot be fetched, then recovers on a later call", async () => {
    await expect(
      readLifebarDocument(textBytes("[Files]"), {
        ...lifebarWasmTestOptions,
        fetchWasmBytes: async () => {
          throw new Error("network down");
        },
      }),
    ).rejects.toThrow("network down");

    const retry = await readLifebarDocument(
      textBytes("[Files]"),
      lifebarWasmTestOptions,
    );

    expect(retry).toEqual({
      ok: true,
      document: { sections: [{ name: "Files", line: 1, entries: [] }] },
    });
  });
});

describe("writeLifebarDefinition", () => {
  it("returns the exact original bytes when the document is unmodified", async () => {
    const read = await readLifebarDocument(
      fixtureBytes,
      lifebarWasmTestOptions,
    );
    if (!read.ok) throw new Error(read.error);

    const written = await writeLifebarDefinition(
      fixtureBytes,
      read.document,
      lifebarWasmTestOptions,
    );

    expect(written.ok).toBe(true);
    if (!written.ok) throw new Error(written.error);
    expect(Array.from(written.bytes)).toEqual(Array.from(fixtureBytes));
  });

  it("changes only the edited line and keeps comments, spacing and line endings", async () => {
    const source =
      "; keep me\r\n[Round]\r\npos   =  1,1 ; note\r\nzoom = 2\r\n";
    const read = await readLifebarDocument(
      textBytes(source),
      lifebarWasmTestOptions,
    );
    if (!read.ok) throw new Error(read.error);
    read.document.sections[0].entries[1].value = "3";

    const written = await writeLifebarDefinition(
      textBytes(source),
      read.document,
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    expect(bytesText(written.bytes)).toBe(
      "; keep me\r\n[Round]\r\npos   =  1,1 ; note\r\nzoom = 3\r\n",
    );
  });

  it("keeps a byte order mark and an unknown key untouched", async () => {
    const source = "﻿[Round]\nmystery.key = abc\npos = 1,1\n";
    const read = await readLifebarDocument(
      textBytes(source),
      lifebarWasmTestOptions,
    );
    if (!read.ok) throw new Error(read.error);
    read.document.sections[0].entries[1].value = "9,9";

    const written = await writeLifebarDefinition(
      textBytes(source),
      read.document,
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    expect(bytesText(written.bytes)).toBe(
      "﻿[Round]\nmystery.key = abc\npos = 9,9\n",
    );
    expect(Array.from(written.bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("writes a new document made of line-0 sections from an empty source", async () => {
    const written = await writeLifebarDefinition(
      new Uint8Array(),
      {
        sections: [
          {
            name: "Life Bar 0",
            line: 0,
            entries: [
              { key: "pos", value: "0, 0", line: 0 },
              { key: "p1.bg0.spr", value: "", line: 0 },
            ],
          },
        ],
      },
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    const reread = await readLifebarDocument(
      written.bytes,
      lifebarWasmTestOptions,
    );
    expect(bytesText(written.bytes)).toBe(
      "[Life Bar 0]\npos = 0, 0\np1.bg0.spr = \n",
    );
    expect(reread).toEqual({
      ok: true,
      document: {
        sections: [
          {
            name: "Life Bar 0",
            line: expect.any(Number),
            entries: [
              { key: "pos", value: "0, 0", line: expect.any(Number) },
              { key: "p1.bg0.spr", value: "", line: expect.any(Number) },
            ],
          },
        ],
      },
    });
  });

  it("adds a line-0 entry and removes an entry missing from the document", async () => {
    const source = "[Round]\npos = 1,1\nzoom = 2\n";
    const read = await readLifebarDocument(
      textBytes(source),
      lifebarWasmTestOptions,
    );
    if (!read.ok) throw new Error(read.error);
    const section = read.document.sections[0];
    section.entries.shift();
    section.entries.push({ key: "offset", value: "4,4", line: 0 });

    const written = await writeLifebarDefinition(
      textBytes(source),
      read.document,
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    expect(bytesText(written.bytes)).toBe("[Round]\nzoom = 2\noffset = 4,4\n");
  });

  it("writes an entry to add after the line it names, among the lines of its section", async () => {
    const source = "[Round]\npos = 1,1\n; note\nzoom = 2\n";
    const read = await readLifebarDocument(
      textBytes(source),
      lifebarWasmTestOptions,
    );
    if (!read.ok) throw new Error(read.error);
    const section = read.document.sections[0];
    const [pos, zoom] = section.entries;
    section.entries = [
      pos,
      { key: "offset", value: "4,4", line: 0, after: pos.line },
      zoom,
    ];

    const written = await writeLifebarDefinition(
      textBytes(source),
      read.document,
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    expect(bytesText(written.bytes)).toBe(
      "[Round]\npos = 1,1\noffset = 4,4\n; note\nzoom = 2\n",
    );
  });

  it("refuses a value holding a line break, with the library's message", async () => {
    const source = "[Round]\npos = 1,1\n";
    const read = await readLifebarDocument(
      textBytes(source),
      lifebarWasmTestOptions,
    );
    if (!read.ok) throw new Error(read.error);
    read.document.sections[0].entries[0].value = "1,1\nzoom = 9";

    const written = await writeLifebarDefinition(
      textBytes(source),
      read.document,
      lifebarWasmTestOptions,
    );

    expect(written.ok).toBe(false);
    if (written.ok) throw new Error("expected a refusal");
    expect(written.error.length).toBeGreaterThan(0);
    expect(written.error).toContain("pos");
  });

  it("rejects when the module cannot be fetched", async () => {
    await expect(
      writeLifebarDefinition(
        new Uint8Array(),
        { sections: [] },
        {
          ...lifebarWasmTestOptions,
          fetchWasmBytes: async () => {
            throw new Error("network down");
          },
        },
      ),
    ).rejects.toThrow("network down");
  });
});

describe("loadSpriteSheet", () => {
  it("loads and instantiates the WASM module and returns typed sprite groups for valid input", async () => {
    const result = await loadSpriteSheet(sffBytes, lifebarWasmTestOptions);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok result");
    expect(result.spriteGroups).toEqual([
      {
        index: 0,
        sprites: [
          {
            group: 0,
            image: 0,
            width: 57,
            height: 103,
            axisX: 25,
            axisY: 99,
            palette: 0,
          },
        ],
      },
    ]);
  });

  it("returns a typed error instead of throwing when the bytes are malformed", async () => {
    const garbageBytes = textBytes("this is not a valid .sff file");

    const result = await loadSpriteSheet(garbageBytes, lifebarWasmTestOptions);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected error result");
    expect(result.error.length).toBeGreaterThan(0);
  });

  it("returns a typed error instead of throwing for empty input", async () => {
    const result = await loadSpriteSheet(
      new Uint8Array(0),
      lifebarWasmTestOptions,
    );

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected error result");
    expect(typeof result.error).toBe("string");
    expect(result.error.length).toBeGreaterThan(0);
  });

  it("still returns a correct result after a prior call reported an error", async () => {
    const errorResult = await loadSpriteSheet(
      textBytes("garbage"),
      lifebarWasmTestOptions,
    );
    expect(errorResult.ok).toBe(false);

    const okResult = await loadSpriteSheet(sffBytes, lifebarWasmTestOptions);

    expect(okResult.ok).toBe(true);
    if (!okResult.ok) throw new Error("expected ok result");
    expect(okResult.spriteGroups).toHaveLength(1);
  });

  it("reuses the same WASM instantiation across repeated calls instead of re-fetching", async () => {
    let wasmExecFetchCount = 0;
    let wasmBytesFetchCount = 0;
    const countingOptions = {
      fetchWasmExecSource: async () => {
        wasmExecFetchCount++;
        return lifebarWasmTestOptions.fetchWasmExecSource();
      },
      fetchWasmBytes: async () => {
        wasmBytesFetchCount++;
        return lifebarWasmTestOptions.fetchWasmBytes();
      },
    };

    await loadSpriteSheet(sffBytes, countingOptions);
    await loadSpriteSheet(sffBytes, countingOptions);

    expect(wasmExecFetchCount).toBe(1);
    expect(wasmBytesFetchCount).toBe(1);
  });

  it("propagates a fetch failure (e.g. WASM assets not downloaded) instead of hanging or returning a false success", async () => {
    const failingOptions = {
      fetchWasmExecSource: async () => {
        throw new Error("404 not found: ./wasm/lifebar/wasm_exec.js");
      },
      fetchWasmBytes: lifebarWasmTestOptions.fetchWasmBytes,
    };

    await expect(loadSpriteSheet(sffBytes, failingOptions)).rejects.toThrow(
      "404 not found",
    );
  });
});

describe("resolveSpritePixels", () => {
  it("decodes a real sprite's pixels at its correct dimensions", async () => {
    const [result] = await resolveSpritePixels(
      sffBytes,
      [[0, 0]],
      null,
      lifebarWasmTestOptions,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok result");
    expect(result.width).toBe(57);
    expect(result.height).toBe(103);
    expect(result.pixels).toBeInstanceOf(Uint8Array);
    expect(result.pixels.length).toBe(57 * 103 * 4);
  });

  it("decodes several sprites in one batched call, one typed result per request in order", async () => {
    const results = await resolveSpritePixels(
      sffBytes,
      [
        [0, 0],
        [999, 999],
      ],
      null,
      lifebarWasmTestOptions,
    );

    expect(results).toHaveLength(2);
    expect(results[0].ok).toBe(true);
    expect(results[1].ok).toBe(false);
  });

  it("returns a distinguishable error for a sprite that doesn't exist, instead of throwing", async () => {
    const [result] = await resolveSpritePixels(
      sffBytes,
      [[999, 999]],
      null,
      lifebarWasmTestOptions,
    );

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected error result");
    expect(result.error).toContain("sprite not found");
  });

  it("returns a typed error instead of throwing for malformed sffBytes", async () => {
    const garbageBytes = textBytes("this is not a valid .sff file");

    const [result] = await resolveSpritePixels(
      garbageBytes,
      [[0, 0]],
      null,
      lifebarWasmTestOptions,
    );

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected error result");
    expect(result.error.length).toBeGreaterThan(0);
  });
});

describe("resolveSpritePixels after an internal module error", () => {
  it("answers every request with the module's error when one request panics the call", async () => {
    // A null request makes the module panic mid-batch; it recovers into a
    // single error entry, not one entry per request.
    const results = await resolveSpritePixels(
      sffBytes,
      [[0, 0], null as unknown as [number, number]],
      null,
      lifebarWasmTestOptions,
    );

    expect(results).toHaveLength(2);
    expect(results.map((r) => r.ok)).toEqual([false, false]);
    const first = results[0];
    if (first.ok) throw new Error("expected error result");
    expect(first.error).toContain("invalid argument");
  });
});

describe("resolveLoadedSprites", () => {
  // The sprites are decoded without waiting, once the module is up.
  beforeEach(async () => {
    await loadSpriteSheet(sffBytes, lifebarWasmTestOptions);
  });

  it("decodes a real sprite's pixels at its correct dimensions", async () => {
    const [result] = resolveLoadedSprites(sffBytes, [[0, 0]]);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok result");
    expect(result.width).toBe(57);
    expect(result.height).toBe(103);
    expect(result.pixels).toBeInstanceOf(Uint8Array);
    expect(result.pixels.length).toBe(57 * 103 * 4);
  });

  it("decodes several sprites in one batched call, one typed result per request in order", async () => {
    const results = resolveLoadedSprites(sffBytes, [
      [0, 0],
      [999, 999],
    ]);

    expect(results).toHaveLength(2);
    expect(results[0].ok).toBe(true);
    expect(results[1].ok).toBe(false);
  });

  it("returns a distinguishable error for a sprite that doesn't exist, instead of throwing", async () => {
    const [result] = resolveLoadedSprites(sffBytes, [[999, 999]]);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected error result");
    expect(result.error).toContain("sprite not found");
  });

  it("returns a typed error instead of throwing for malformed sffBytes", async () => {
    const garbageBytes = textBytes("this is not a valid .sff file");

    const [result] = resolveLoadedSprites(garbageBytes, [[0, 0]]);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected error result");
    expect(result.error.length).toBeGreaterThan(0);
  });
});

describe("resolveLoadedSprites after an internal module error", () => {
  beforeEach(async () => {
    await loadSpriteSheet(sffBytes, lifebarWasmTestOptions);
  });

  it("answers every request with the module's error when one request panics the call", async () => {
    // A null request makes the module panic mid-batch; it recovers into a
    // single error entry, not one entry per request.
    const results = resolveLoadedSprites(sffBytes, [
      [0, 0],
      null as unknown as [number, number],
    ]);

    expect(results).toHaveLength(2);
    expect(results.map((r) => r.ok)).toEqual([false, false]);
    const first = results[0];
    if (first.ok) throw new Error("expected error result");
    expect(first.error).toContain("invalid argument");
  });
});

const numFnt = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "testdata", "num1.fnt")),
);

const viewDef = [
  "[Info]",
  "localcoord = 320,240",
  "[Files]",
  "sff = v1-basic.sff",
  "[Lifebar]",
  "p1.pos = 8,8",
  "p1.bg0.spr = 0,0",
  "p1.range.x = 0,56",
  "p2.pos = 180,8",
  "p2.bg0.spr = 0,0",
  "p2.range.x = 0,56",
].join("\n");

const fighter = { name: "A", life: 100, lifeMax: 100 };
const side = {
  team: { mode: "single", size: 1 },
  fighters: [fighter],
};
const matchState = JSON.stringify({ sides: [side, side], seconds: 60 });

function viewFiles(): Record<string, Uint8Array> {
  return { "fight.def": textBytes(viewDef), "v1-basic.sff": sffBytes };
}

describe("the lifebar view", () => {
  it("opens a lifebar and composes a list holding the sprite its bar names", async () => {
    const opened = await openLifebarView(
      "fight.def",
      viewFiles(),
      lifebarWasmTestOptions,
    );
    if (!opened.ok) throw new Error(opened.error);
    expect(opened.info.sheet).toBe("v1-basic.sff");
    expect(opened.info.finishCallDelay).toBe(10);
    expect(opened.info.ikemenVersion).toBe("");

    const composed = composeLifebarView(opened.view, matchState, 0);
    if (!composed.ok) throw new Error(composed.error);
    const list = JSON.parse(composed.list) as { ops: number[][] };
    const sprites = list.ops.filter((op) => op[0] === 0);
    expect(sprites.map((op) => [op[1], op[2]])).toEqual([
      [0, 0],
      [0, 0],
    ]);
    expect(closeLifebarView(opened.view)).toEqual({ ok: true });
  });

  it("lists the fonts a view draws and places the glyphs of a text in one of them", async () => {
    const opened = await openLifebarView(
      "fight.def",
      {
        "fight.def": textBytes(
          viewDef.replace(
            "sff = v1-basic.sff",
            "sff = v1-basic.sff\nfont1 = num1.fnt",
          ),
        ),
        "v1-basic.sff": sffBytes,
        "num1.fnt": numFnt,
      },
      lifebarWasmTestOptions,
    );
    if (!opened.ok) throw new Error(opened.error);

    const fonts = listViewFonts(opened.view);
    if (!fonts.ok) throw new Error(fonts.error);
    const first = fonts.fonts.find((font) => font.number === 1);
    expect(first?.banks).toBeGreaterThanOrEqual(1);
    expect(first?.glyphs).toBeGreaterThan(9);

    const sample = sampleViewText(opened.view, 1, 0, "10");
    if (!sample.ok) throw new Error(sample.error);
    expect(sample.glyphs.map((glyph) => glyph.r)).toEqual([49, 48]);
    expect(sample.glyphs[0].x).toBe(0);
    expect(sample.glyphs[1].x).toBeGreaterThan(sample.glyphs[0].x);
    expect(sample.width).toBeGreaterThan(9);
    expect(sample.height).toBeGreaterThanOrEqual(13);

    const missing = sampleViewText(opened.view, 99, 0, "1");
    expect(missing.ok).toBe(false);
    closeLifebarView(opened.view);
  });

  it("draws a lifebar with no localcoord at the size of the screenpack it is opened under, 320 x 240 when none is said", async () => {
    const bare = viewDef.replace("localcoord = 320,240\n", "");
    const files = { "fight.def": textBytes(bare), "v1-basic.sff": sffBytes };
    const firstX = async (screenpack?: [number, number]) => {
      const opened = await openLifebarView(
        "fight.def",
        files,
        lifebarWasmTestOptions,
        screenpack,
      );
      if (!opened.ok) throw new Error(opened.error);
      const composed = composeLifebarView(opened.view, matchState, 0);
      if (!composed.ok) throw new Error(composed.error);
      closeLifebarView(opened.view);
      const list = JSON.parse(composed.list) as { ops: number[][] };
      return list.ops.filter((op) => op[0] === 0)[0][3];
    };

    const plain = await firstX();
    const wide = await firstX([1280, 720]);

    expect(Math.abs(wide)).toBeLessThanOrEqual(Math.abs(plain) / 2);
    expect(wide).not.toBe(plain);
  });

  it("returns a typed error when the lifebar file is not among the files", async () => {
    const opened = await openLifebarView(
      "missing.def",
      viewFiles(),
      lifebarWasmTestOptions,
    );
    expect(opened.ok).toBe(false);
    if (opened.ok) throw new Error("expected error result");
    expect(opened.error.length).toBeGreaterThan(0);
  });

  it("returns a typed error instead of rejecting when the module cannot be fetched", async () => {
    const opened = await openLifebarView("fight.def", viewFiles(), {
      ...lifebarWasmTestOptions,
      fetchWasmBytes: async () => {
        throw new Error("network down");
      },
    });
    expect(opened).toEqual({ ok: false, error: "network down" });
  });

  it("returns a typed error for a closed view and for a state that is not JSON", async () => {
    const opened = await openLifebarView(
      "fight.def",
      viewFiles(),
      lifebarWasmTestOptions,
    );
    if (!opened.ok) throw new Error(opened.error);

    const broken = composeLifebarView(opened.view, "{not json", 0);
    expect(broken.ok).toBe(false);

    closeLifebarView(opened.view);
    const closed = composeLifebarView(opened.view, matchState, 0);
    expect(closed.ok).toBe(false);
    expect(closeLifebarView(opened.view).ok).toBe(false);
  });

  it("returns a typed error for a glyph of a lifebar without fonts", async () => {
    const opened = await openLifebarView(
      "fight.def",
      viewFiles(),
      lifebarWasmTestOptions,
    );
    if (!opened.ok) throw new Error(opened.error);
    const glyph = readViewGlyph(opened.view, 1, 0, 65);
    expect(glyph.ok).toBe(false);
    closeLifebarView(opened.view);
  });
});

describe("the lifebar view before the module is up", () => {
  it("answers typed errors instead of throwing", () => {
    Reflect.deleteProperty(globalThis, "OpenKakutouLifebar");
    expect(composeLifebarView(1, matchState, 0).ok).toBe(false);
    expect(readViewGlyph(1, 0, 0, 65).ok).toBe(false);
    expect(closeLifebarView(1).ok).toBe(false);
    expect(resolveLoadedSprites(sffBytes, [[0, 0]])[0].ok).toBe(false);
  });
});
