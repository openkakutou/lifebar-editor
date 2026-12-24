#!/usr/bin/env node
// Downloads the fnt.wasm and wasm_exec.js release assets published by
// openkakutou/fnt for a pinned version tag: the library whose `writeTrueTypeDef`
// writes the font .def of a TrueType file. Same download as the lifebar's.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "./download-lifebar-wasm.mjs";

export const FNT = Object.freeze({
  repo: "openkakutou/fnt",
  assets: ["fnt.wasm", "wasm_exec.js"],
  outDir: "public/wasm/fnt",
});

const isMainModule =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) ===
    path.resolve(process.argv[1]);
if (isMainModule) {
  main(process.argv.slice(2), FNT).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
