import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { loadSpriteSheet, resetWasmBridgeForTests } from "./bridge.ts";
import {
  readLifebarDocument,
  resetLifebarBridgeForTests,
  writeLifebarDefinition,
} from "./lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "./lifebar-wasm-test-options.ts";

function textBytes(text: string): Uint8Array {
  // Wrapped so the bytes are jsdom-realm: see bridge.test.ts.
  return new Uint8Array(new TextEncoder().encode(text));
}

function bytesText(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
}

const publicWasmDir = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "public",
  "wasm",
);
const sffTestOptions = {
  fetchWasmExecSource: async () =>
    readFileSync(path.join(publicWasmDir, "wasm_exec.js"), "utf-8"),
  fetchWasmBytes: async () =>
    new Uint8Array(readFileSync(path.join(publicWasmDir, "sff.wasm"))),
};
const sffBytes = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "testdata", "v1-basic.sff")),
);
const fixtureBytes = new Uint8Array(
  readFileSync(
    path.resolve(
      import.meta.dirname,
      "..",
      "..",
      "tests",
      "visual",
      "fixtures",
      "lifebar-pack",
      "fight.def",
    ),
  ),
);

beforeEach(() => {
  resetLifebarBridgeForTests();
  resetWasmBridgeForTests();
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

  it("works alongside the sff module in the same process, in either order", async () => {
    const sffBefore = await loadSpriteSheet(sffBytes, sffTestOptions);
    const lifebar = await readLifebarDocument(
      textBytes("[Files]\nsff = fight.sff"),
      lifebarWasmTestOptions,
    );
    const sffAfter = await loadSpriteSheet(sffBytes, sffTestOptions);

    expect(sffBefore.ok).toBe(true);
    expect(lifebar).toEqual({
      ok: true,
      document: {
        sections: [
          {
            name: "Files",
            line: 1,
            entries: [{ key: "sff", value: "fight.sff", line: 2 }],
          },
        ],
      },
    });
    expect(sffAfter).toEqual(sffBefore);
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
