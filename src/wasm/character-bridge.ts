// The character library's WebAssembly build, loaded on its own and only when a
// sprite sheet is made or added to: `saveSff` writes a sheet from pictures
// (docs/wasm.md of the character library). Same loading as the lifebar bridge,
// a second Go runtime beside it.
import type { LifebarBridgeOptions } from "./lifebar-bridge.ts";

const DEFAULT_WASM_EXEC_URL = "./wasm/character/wasm_exec.js";
const DEFAULT_WASM_BINARY_URL = "./wasm/character/character.wasm";

/** One edit of `saveSff`: a picture added to the sheet (straight-alpha RGBA, `pixels` the index of its buffer). */
export interface SheetEdit {
  kind: "add";
  group: number;
  image: number;
  width: number;
  height: number;
  axisX: number;
  axisY: number;
  colors: "rgba";
  pixels: number;
}

interface OpenKakutouCharacterGlobal {
  saveSff(
    original: Uint8Array,
    editsJSON: string,
    buffers: Uint8Array[],
  ): { bytes: Uint8Array | null; error: string | null };
}

interface GoRuntime {
  importObject: WebAssembly.Imports;
  run(instance: WebAssembly.Instance): Promise<void>;
}

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `failed to fetch ${url}: ${response.status} ${response.statusText}`,
    );
  }
  return response;
}

let readyPromise: Promise<void> | null = null;

async function instantiate(options: LifebarBridgeOptions): Promise<void> {
  const source =
    options.fetchWasmExecSource === undefined
      ? await (await fetchOk(DEFAULT_WASM_EXEC_URL)).text()
      : await options.fetchWasmExecSource();
  // wasm_exec.js assigns `globalThis.Go`; the class it makes is the one used
  // below, whatever the lifebar bridge's own runtime is.
  new Function(source)();
  const Go = (globalThis as unknown as { Go: new () => GoRuntime }).Go;
  const go = new Go();
  const bytes =
    options.fetchWasmBytes === undefined
      ? new Uint8Array(
          await (await fetchOk(DEFAULT_WASM_BINARY_URL)).arrayBuffer(),
        )
      : await options.fetchWasmBytes();
  const { instance } = await WebAssembly.instantiate(
    bytes as BufferSource,
    go.importObject,
  );
  // Not awaited: Go's main() registers OpenKakutouCharacter and then blocks.
  void go.run(instance);
}

function ready(options: LifebarBridgeOptions): Promise<void> {
  if (readyPromise === null) {
    readyPromise = instantiate(options).catch((error: unknown) => {
      readyPromise = null;
      throw error;
    });
  }
  return readyPromise;
}

/** Resets the memoized WASM instantiation. Test-only. */
export function resetCharacterBridgeForTests(): void {
  readyPromise = null;
}

export type SaveSheetResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; error: string };

/**
 * `original` with the `edits` applied: empty bytes start a new version 2 sheet.
 * A refusal of the library (a key already in the sheet, a size, a colour the
 * version cannot hold) comes back as `error`, naming the sprite.
 */
export async function saveSheet(
  original: Uint8Array,
  edits: readonly SheetEdit[],
  buffers: readonly Uint8Array[],
  options: LifebarBridgeOptions = {},
): Promise<SaveSheetResult> {
  await ready(options);
  const character = (
    globalThis as unknown as {
      OpenKakutouCharacter: OpenKakutouCharacterGlobal;
    }
  ).OpenKakutouCharacter;
  const out = character.saveSff(original, JSON.stringify(edits), [...buffers]);
  if (out.error !== null && out.error !== undefined && out.error !== "") {
    return { ok: false, error: out.error };
  }
  if (out.bytes === null || out.bytes === undefined) {
    return { ok: false, error: "saveSff returned no bytes and no error" };
  }
  return { ok: true, bytes: out.bytes };
}
