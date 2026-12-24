// The fnt library's WebAssembly build (`OpenKakutouFnt`), loaded on its own and
// only when a font is made or read: it writes the font `.def` Ikemen GO reads
// for a TrueType file and reads one back. A third Go runtime beside the
// lifebar's and the character library's.
import type { LifebarBridgeOptions } from "./lifebar-bridge.ts";

const DEFAULT_WASM_EXEC_URL = "./wasm/fnt/wasm_exec.js";
const DEFAULT_WASM_BINARY_URL = "./wasm/fnt/fnt.wasm";

interface OpenKakutouFntGlobal {
  writeTrueTypeDef(json: string): {
    bytes: Uint8Array | null;
    error: string | null;
  };
  parseDef(bytes: Uint8Array): {
    font: { type: string; file: string } | null;
    error: string | null;
  };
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
let loaded = false;

async function instantiate(options: LifebarBridgeOptions): Promise<void> {
  const source =
    options.fetchWasmExecSource === undefined
      ? await (await fetchOk(DEFAULT_WASM_EXEC_URL)).text()
      : await options.fetchWasmExecSource();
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
  void go.run(instance);
  loaded = true;
}

/** Brings the module up (once); resolves when `trueTypeFileOf` can answer. */
export function loadFnt(options: LifebarBridgeOptions = {}): Promise<void> {
  if (readyPromise === null) {
    readyPromise = instantiate(options).catch((error: unknown) => {
      readyPromise = null;
      throw error;
    });
  }
  return readyPromise;
}

/** Whether `trueTypeFileOf` can answer yet. */
export function isFntLoaded(): boolean {
  return loaded;
}

/** Resets the memoized instantiation. Test-only. */
export function resetFntBridgeForTests(): void {
  readyPromise = null;
  loaded = false;
}

function fnt(): OpenKakutouFntGlobal {
  return (globalThis as unknown as { OpenKakutouFnt: OpenKakutouFntGlobal })
    .OpenKakutouFnt;
}

export interface TrueTypeDefSpec {
  /** The TrueType or OpenType file the `.def` names, beside it. */
  file: string;
  /** The height the font is drawn at (the width is not used). */
  sizeY: number;
}

export type TrueTypeDefResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; error: string };

/** The font `.def` of a TrueType file, as the library writes it; the library's refusal comes back as `error`. */
export async function writeTrueTypeDef(
  spec: TrueTypeDefSpec,
  options: LifebarBridgeOptions = {},
): Promise<TrueTypeDefResult> {
  await loadFnt(options);
  const out = fnt().writeTrueTypeDef(
    JSON.stringify({
      file: spec.file,
      sizeX: 0,
      sizeY: spec.sizeY,
      spacingX: 0,
      spacingY: 0,
      offsetX: 0,
      offsetY: 0,
    }),
  );
  if (out.error !== null && out.error !== undefined && out.error !== "") {
    return { ok: false, error: out.error };
  }
  if (out.bytes === null || out.bytes === undefined) {
    return {
      ok: false,
      error: "writeTrueTypeDef returned no bytes and no error",
    };
  }
  return { ok: true, bytes: out.bytes };
}

/** The TrueType file a font `.def` names; `null` for another kind of font, and until the module is loaded. */
export function trueTypeFileOf(bytes: Uint8Array): string | null {
  if (!loaded) return null;
  // A copy made here, in the page's own realm: the module checks it is a Uint8Array of that realm.
  const read = fnt().parseDef(new Uint8Array(bytes));
  if (read.font === null || read.font === undefined) return null;
  if (read.font.type.toLowerCase() !== "truetype" || read.font.file === "")
    return null;
  return read.font.file;
}
