#!/usr/bin/env node
// Downloads the character.wasm and wasm_exec.js release assets published by
// openkakutou/character for a pinned version tag: the library whose `saveSff`
// writes a sprite sheet made from pictures. Same download as the lifebar's.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "./download-lifebar-wasm.mjs";

export const CHARACTER = Object.freeze({
  repo: "openkakutou/character",
  assets: ["character.wasm", "wasm_exec.js"],
  outDir: "public/wasm/character",
});

const isMainModule =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) ===
    path.resolve(process.argv[1]);
if (isMainModule) {
  main(process.argv.slice(2), CHARACTER).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
