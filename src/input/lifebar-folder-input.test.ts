import { beforeEach, describe, expect, it } from "vitest";
import { resetLifebarBridgeForTests } from "../wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "../wasm/lifebar-wasm-test-options.ts";
import type { GatheredFile } from "./folder-entries.ts";
import {
  loadLifebarFromChosenEntry,
  loadLifebarFromFolderFiles,
  readFileAsBytes,
  resolveCandidates,
} from "./lifebar-folder-input.ts";

function textBytes(text: string): Uint8Array {
  // Wrapped so the bytes are jsdom-realm: the WASM module only takes those.
  return new Uint8Array(new TextEncoder().encode(text));
}

beforeEach(() => {
  resetLifebarBridgeForTests();
});

function entry(relativePath: string, contents = "x"): GatheredFile {
  return {
    file: new File([contents], relativePath.split("/").pop() ?? relativePath),
    relativePath,
  };
}

describe("resolveCandidates", () => {
  it("reports no-files when the folder yielded nothing at all", () => {
    expect(resolveCandidates([])).toEqual({ status: "no-files" });
  });

  it("reports no-candidate when files exist but none is a .def file", () => {
    expect(resolveCandidates([entry("pack/font.fnt")])).toEqual({
      status: "no-candidate",
    });
  });

  it("resolves automatically when exactly one candidate is found", () => {
    const fightDef = entry("pack/fight.def");
    expect(resolveCandidates([fightDef, entry("pack/font.fnt")])).toEqual({
      status: "success",
      entry: fightDef,
    });
  });

  it("asks for a selection when multiple candidates are found", () => {
    const first = entry("pack/fight.def");
    const second = entry("pack/alt/fight2.def");
    expect(resolveCandidates([first, second])).toEqual({
      status: "needs-selection",
      candidates: [first, second],
    });
  });

  it("matches the .def extension case-insensitively", () => {
    const fightDef = entry("pack/FIGHT.DEF");
    expect(resolveCandidates([fightDef])).toEqual({
      status: "success",
      entry: fightDef,
    });
  });
});

describe("loadLifebarFromFolderFiles", () => {
  it("reads the sole candidate through the lifebar library and returns its document and original bytes", async () => {
    const fightDef = entry("pack/fight.def");
    const bytes = textBytes("[Info]\nname = Default\n");

    const result = await loadLifebarFromFolderFiles([fightDef], {
      readFileBytes: async () => bytes,
      bridgeOptions: lifebarWasmTestOptions,
    });

    expect(result).toEqual({
      status: "success",
      fileName: "fight.def",
      relativePath: "pack/fight.def",
      document: {
        sections: [
          {
            name: "Info",
            entries: [{ key: "name", value: "Default", line: 2 }],
            line: 1,
          },
        ],
      },
      source: textBytes("[Info]\nname = Default\n"),
    });
  });

  it("keeps duplicate sections and keys as separate ordered items", async () => {
    const result = await loadLifebarFromFolderFiles([entry("pack/fight.def")], {
      readFileBytes: async () => textBytes("[A]\nk = 1\nk = 2\n[A]\n"),
      bridgeOptions: lifebarWasmTestOptions,
    });

    if (result.status !== "success") throw new Error("expected success");
    expect(result.document).toEqual({
      sections: [
        {
          name: "A",
          line: 1,
          entries: [
            { key: "k", value: "1", line: 2 },
            { key: "k", value: "2", line: 3 },
          ],
        },
        { name: "A", line: 4, entries: [] },
      ],
    });
  });

  it("loads a file the old parser refused but Ikemen GO reads (unclosed header, stray key line)", async () => {
    const result = await loadLifebarFromFolderFiles([entry("pack/fight.def")], {
      readFileBytes: async () =>
        textBytes("[Files\nsff = x\n[Round]\nnot here\npos = 1,1\n"),
      bridgeOptions: lifebarWasmTestOptions,
    });

    if (result.status !== "success") throw new Error("expected success");
    expect(result.document).toEqual({
      sections: [
        {
          name: "Round",
          line: 3,
          entries: [
            { key: "not", value: "", line: 4 },
            { key: "pos", value: "1,1", line: 5 },
          ],
        },
      ],
    });
  });

  it("passes through no-files without attempting to read anything", async () => {
    const result = await loadLifebarFromFolderFiles([], {
      readFileBytes: async () => {
        throw new Error("should not be called");
      },
    });

    expect(result).toEqual({ status: "no-files" });
  });

  it("passes through no-candidate without attempting to read anything", async () => {
    const result = await loadLifebarFromFolderFiles([entry("pack/font.fnt")], {
      readFileBytes: async () => {
        throw new Error("should not be called");
      },
    });

    expect(result).toEqual({ status: "no-candidate" });
  });

  it("passes through needs-selection without reading any candidate yet", async () => {
    const first = entry("pack/fight.def");
    const second = entry("pack/alt/fight2.def");

    const result = await loadLifebarFromFolderFiles([first, second], {
      readFileBytes: async () => {
        throw new Error("should not be called");
      },
    });

    expect(result).toEqual({
      status: "needs-selection",
      candidates: [first, second],
    });
  });

  it("reports a read-error naming the file that failed to read", async () => {
    const fightDef = entry("pack/fight.def");

    const result = await loadLifebarFromFolderFiles([fightDef], {
      readFileBytes: async () => {
        throw new Error("disk gremlin");
      },
    });

    expect(result).toEqual({
      status: "read-error",
      fileName: "fight.def",
      message: "disk gremlin",
    });
  });

  it("reports a parse-error carrying the message when the lifebar WASM module cannot be brought up", async () => {
    const result = await loadLifebarFromFolderFiles([entry("pack/fight.def")], {
      readFileBytes: async () => new Uint8Array(),
      bridgeOptions: {
        fetchWasmExecSource: async () => {
          throw new Error("assets missing");
        },
      },
    });

    expect(result).toEqual({
      status: "parse-error",
      fileName: "fight.def",
      message: "assets missing",
    });
  });
});

describe("loadLifebarFromChosenEntry", () => {
  it("reads a specific entry directly, e.g. after a multi-candidate pick", async () => {
    const chosen = entry("pack/alt/fight2.def");

    const result = await loadLifebarFromChosenEntry(chosen, {
      readFileBytes: async () => textBytes("[Round]\npos = 1,1\n"),
      bridgeOptions: lifebarWasmTestOptions,
    });

    expect(result).toEqual({
      status: "success",
      fileName: "fight2.def",
      relativePath: "pack/alt/fight2.def",
      document: {
        sections: [
          {
            name: "Round",
            entries: [{ key: "pos", value: "1,1", line: 2 }],
            line: 1,
          },
        ],
      },
      source: textBytes("[Round]\npos = 1,1\n"),
    });
  });

  it("returns a read-error for a chosen entry that fails to read", async () => {
    const chosen = entry("pack/alt/fight2.def");

    const result = await loadLifebarFromChosenEntry(chosen, {
      readFileBytes: async () => {
        throw new Error("simulated unreadable file");
      },
    });

    expect(result).toEqual({
      status: "read-error",
      fileName: "fight2.def",
      message: "simulated unreadable file",
    });
  });
});

describe("readFileAsBytes", () => {
  it("returns a file's exact bytes, including a byte order mark and a non-UTF-8 byte", async () => {
    const file = new File(
      [new Uint8Array([0xef, 0xbb, 0xbf, 0x5b, 0xff])],
      "x.def",
    );

    const bytes = await readFileAsBytes(file);

    expect(Array.from(bytes)).toEqual([0xef, 0xbb, 0xbf, 0x5b, 0xff]);
  });

  it("returns no bytes for an empty file", async () => {
    const bytes = await readFileAsBytes(new File([], "empty.def"));

    expect(bytes.length).toBe(0);
  });
});
