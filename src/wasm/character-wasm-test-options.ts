// Test-only: Node-backed stand-ins for the character bridge's fetches, reading
// the real downloaded assets from public/wasm/character/ (gitignored, fetched
// by `npm run wasm:download:character`).
import { readFileSync } from "node:fs";
import path from "node:path";

const characterWasmDir = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "public",
  "wasm",
  "character",
);

export const characterWasmTestOptions = {
  fetchWasmExecSource: async () =>
    readFileSync(path.join(characterWasmDir, "wasm_exec.js"), "utf-8"),
  fetchWasmBytes: async () =>
    new Uint8Array(readFileSync(path.join(characterWasmDir, "character.wasm"))),
};
