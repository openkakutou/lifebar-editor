import { beforeEach, describe, expect, it } from "vitest";
import { resetLifebarBridgeForTests } from "../wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "../wasm/lifebar-wasm-test-options.ts";
import type { GatheredFile } from "./folder-entries.ts";
import {
  type LifebarFolderInputOptions,
  loadLifebarFromChosenEntry,
  loadLifebarFromFolderFiles,
  resolveCandidates,
} from "./lifebar-folder-input.ts";

// Wrapped in `new Uint8Array(...)`: see src/wasm/lifebar-bridge.test.ts.
function defFileOptions(text: string): LifebarFolderInputOptions {
  return {
    readFileBytes: async () => new Uint8Array(new TextEncoder().encode(text)),
    bridgeOptions: lifebarWasmTestOptions,
  };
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

  it("asks for a selection when multiple candidates are found and none is named fight.def", () => {
    const first = entry("pack/lifebar-a.def");
    const second = entry("pack/alt/lifebar-b.def");
    expect(resolveCandidates([first, second])).toEqual({
      status: "needs-selection",
      candidates: [first, second],
    });
  });

  it("resolves to the one fight.def when font and other .def files sit beside it — the real SFZ3 and VHD pack shape", () => {
    const fightDef = entry("VHD/fight.def");
    const files = [
      entry("VHD/font/VPHD_Name.def"),
      fightDef,
      entry("VHD/font/VPHD_Time.def"),
    ];
    expect(resolveCandidates(files)).toEqual({
      status: "success",
      entry: fightDef,
    });
  });

  it("resolves to the fight.def nearest the folder's top when a deeper one exists — the Ikemen GO data folder shape", () => {
    const top = entry("data/fight.def");
    const files = [
      entry("data/mugen1/fight.def"),
      entry("data/system.def"),
      top,
    ];
    expect(resolveCandidates(files)).toEqual({ status: "success", entry: top });
  });

  it("matches fight.def whatever its letter case", () => {
    const fightDef = entry("pack/Fight.DEF");
    expect(resolveCandidates([entry("pack/other.def"), fightDef])).toEqual({
      status: "success",
      entry: fightDef,
    });
  });

  it("lists the fight.def files first when two sit at the same depth", () => {
    const a = entry("pack/a/fight.def");
    const b = entry("pack/b/fight.def");
    const other = entry("pack/other.def");
    expect(resolveCandidates([other, a, b])).toEqual({
      status: "needs-selection",
      candidates: [a, b, other],
    });
  });
});

describe("loadLifebarFromFolderFiles", () => {
  it("reads and parses the sole candidate on success", async () => {
    const fightDef = entry("pack/fight.def", "[Files]\nfont1 = font.def");

    const result = await loadLifebarFromFolderFiles(
      [fightDef],
      defFileOptions("[Files]\nfont1 = font.def"),
    );

    expect(result).toEqual({
      status: "success",
      fileName: "fight.def",
      relativePath: "pack/fight.def",
      document: {
        sections: [
          {
            name: "Files",
            entries: [{ key: "font1", value: "font.def", line: 2 }],
            line: 1,
          },
        ],
      },
      source: new Uint8Array(
        new TextEncoder().encode("[Files]\nfont1 = font.def"),
      ),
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
    const first = entry("pack/lifebar-a.def");
    const second = entry("pack/alt/lifebar-b.def");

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

  it("reports a parse-error naming the file when the lifebar WASM module cannot be brought up", async () => {
    const fightDef = entry("pack/fight.def");

    const result = await loadLifebarFromFolderFiles([fightDef], {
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

  it("reads a file Ikemen GO reads even though the old parser refused it (stray line, unclosed header)", async () => {
    const fightDef = entry("pack/fight.def");

    const result = await loadLifebarFromFolderFiles(
      [fightDef],
      defFileOptions("[Files]\nnot a key value line\n[Combo\nteam1.pos = 1,2"),
    );

    expect(result).toEqual({
      status: "success",
      fileName: "fight.def",
      relativePath: "pack/fight.def",
      document: {
        sections: [
          {
            name: "Files",
            entries: [{ key: "not", value: "", line: 2 }],
            line: 1,
          },
        ],
      },
      source: new Uint8Array(
        new TextEncoder().encode(
          "[Files]\nnot a key value line\n[Combo\nteam1.pos = 1,2",
        ),
      ),
    });
  });
});

describe("loadLifebarFromChosenEntry", () => {
  it("reads and parses a specific entry directly, e.g. after a multi-candidate pick", async () => {
    const chosen = entry("pack/alt/fight2.def");

    const result = await loadLifebarFromChosenEntry(
      chosen,
      defFileOptions("[Round Time]\nvalue = 99"),
    );

    expect(result).toEqual({
      status: "success",
      fileName: "fight2.def",
      relativePath: "pack/alt/fight2.def",
      document: {
        sections: [
          {
            name: "Round Time",
            entries: [{ key: "value", value: "99", line: 2 }],
            line: 1,
          },
        ],
      },
      source: new Uint8Array(
        new TextEncoder().encode("[Round Time]\nvalue = 99"),
      ),
    });
  });
});
