#!/usr/bin/env node
// Downloads the lifebar.wasm and wasm_exec.js release assets published by
// openkakutou/lifebar, the shared lifebar library this app reads lifebars
// through (.vibe/decisions/014). It reuses download-wasm.mjs with its own
// output directory, so the two `wasm_exec.js` copies (sff and lifebar) never
// collide: a `wasm_exec.js` is only guaranteed compatible with the Go
// toolchain that built the `.wasm` shipped next to it.

import { fileURLToPath } from "node:url";
import { main } from "./download-wasm.mjs";

export const LIFEBAR_RELEASE = Object.freeze({
  repo: "openkakutou/lifebar",
  assets: Object.freeze(["lifebar.wasm", "wasm_exec.js"]),
  outDir: "public/wasm/lifebar",
});

const isMainModule =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMainModule) {
  main(process.argv.slice(2), LIFEBAR_RELEASE).then((exitCode) => {
    process.exitCode = exitCode;
  });
}
