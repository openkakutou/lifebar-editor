// Test-only: Node-backed stand-ins for the lifebar bridge's fetches, reading
// the real downloaded assets from public/wasm/lifebar/ (gitignored, fetched
// by `npm run wasm:download:lifebar`). There is no dev server under jsdom.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { LifebarBridgeOptions } from "./lifebar-bridge.ts";

const lifebarWasmDir = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "public",
  "wasm",
  "lifebar",
);

export const lifebarWasmTestOptions: LifebarBridgeOptions = {
  fetchWasmExecSource: async () =>
    readFileSync(path.join(lifebarWasmDir, "wasm_exec.js"), "utf-8"),
  fetchWasmBytes: async () =>
    new Uint8Array(readFileSync(path.join(lifebarWasmDir, "lifebar.wasm"))),
};
