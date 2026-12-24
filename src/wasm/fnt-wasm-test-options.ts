// Test-only: Node-backed stand-ins for the fnt bridge's fetches, reading the
// real downloaded assets from public/wasm/fnt/ (gitignored, fetched by
// `npm run wasm:download:fnt`).
import { readFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "public",
  "wasm",
  "fnt",
);

export const fntWasmTestOptions = {
  fetchWasmExecSource: async () =>
    readFileSync(path.join(dir, "wasm_exec.js"), "utf-8"),
  fetchWasmBytes: async () =>
    new Uint8Array(readFileSync(path.join(dir, "fnt.wasm"))),
};
