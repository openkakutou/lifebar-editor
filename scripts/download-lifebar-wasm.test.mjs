import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIFEBAR_RELEASE } from "./download-lifebar-wasm.mjs";
import { main } from "./download-wasm.mjs";

let outDir;

beforeEach(async () => {
  outDir = await mkdtemp(path.join(tmpdir(), "download-lifebar-wasm-test-"));
});

afterEach(async () => {
  await rm(outDir, { recursive: true, force: true });
});

describe("lifebar release entry", () => {
  it("downloads the lifebar release assets from openkakutou/lifebar", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    }));

    const exitCode = await main(["v0.9.0"], {
      ...LIFEBAR_RELEASE,
      outDir,
      fetchImpl,
      log: { log() {} },
    });

    expect(exitCode).toBe(0);
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      "https://github.com/openkakutou/lifebar/releases/download/v0.9.0/lifebar.wasm",
      "https://github.com/openkakutou/lifebar/releases/download/v0.9.0/wasm_exec.js",
    ]);
    expect(await readFile(path.join(outDir, "lifebar.wasm"))).toEqual(
      Buffer.from([1, 2, 3]),
    );
  });

  it("writes into its own directory so the sff wasm_exec.js is never overwritten", () => {
    expect(LIFEBAR_RELEASE.outDir).toBe("public/wasm/lifebar");
  });
});
