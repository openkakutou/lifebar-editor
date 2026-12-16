// Bridge to the shared `lifebar` WASM module (github.com/openkakutou/lifebar):
// loads its `wasm_exec.js`, instantiates `lifebar.wasm`, and exposes typed
// wrappers around the global `OpenKakutouLifebar.document` (read) and
// `OpenKakutouLifebar.write` (save) calls. A second,
// independent bridge from `bridge.ts` (which talks to the `sff` module):
// different global (`OpenKakutouLifebar`, not `OpenKakutouSff`), different
// memoized readiness state, different default asset paths
// (`public/wasm/lifebar/`, not `public/wasm/`). The loading strategy is
// deliberately the same as `bridge.ts`'s, repeated per module rather than
// shared, as `stage-viewer-web`'s `sff-bridge.ts` does for its second
// module. See .vibe/decisions/014-lifebar-read-write-through-shared-library.md.
import type { LifebarDocument } from "../lifebar/document.ts";

const DEFAULT_WASM_EXEC_URL = "./wasm/lifebar/wasm_exec.js";
const DEFAULT_WASM_BINARY_URL = "./wasm/lifebar/lifebar.wasm";

/** The `Go` runtime instance `wasm_exec.js` (via `new globalThis.Go()`) produces. */
interface GoRuntime {
  importObject: WebAssembly.Imports;
  run(instance: WebAssembly.Instance): Promise<void>;
}

/** The `{document, error}` shape returned synchronously by `OpenKakutouLifebar.document`. */
interface RawDocumentResult {
  document: string | null;
  error: string | null;
}

/** The `{def, error}` shape returned synchronously by `OpenKakutouLifebar.write`. */
interface RawWriteResult {
  def: Uint8Array | null;
  error: string | null;
}

interface OpenKakutouLifebarGlobal {
  document(defBytes: Uint8Array): RawDocumentResult;
  write(defBytes: Uint8Array, documentJSON: string): RawWriteResult;
}

export interface LifebarBridgeOptions {
  /** Fetches `wasm_exec.js`'s source text. Defaults to `fetch(DEFAULT_WASM_EXEC_URL)`. */
  fetchWasmExecSource?: () => Promise<string>;
  /** Fetches `lifebar.wasm`'s raw bytes. Defaults to `fetch(DEFAULT_WASM_BINARY_URL)`. */
  fetchWasmBytes?: () => Promise<Uint8Array>;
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

async function defaultFetchWasmExecSource(): Promise<string> {
  const response = await fetchOk(DEFAULT_WASM_EXEC_URL);
  return response.text();
}

async function defaultFetchWasmBytes(): Promise<Uint8Array> {
  const response = await fetchOk(DEFAULT_WASM_BINARY_URL);
  return new Uint8Array(await response.arrayBuffer());
}

function getOpenKakutouLifebar(): OpenKakutouLifebarGlobal {
  return (
    globalThis as unknown as { OpenKakutouLifebar: OpenKakutouLifebarGlobal }
  ).OpenKakutouLifebar;
}

// Memoized across calls so repeated reads don't re-fetch or re-instantiate
// the module. Reset between tests via resetLifebarBridgeForTests.
let readyPromise: Promise<void> | null = null;

async function instantiateGoRuntime(
  options: LifebarBridgeOptions,
): Promise<void> {
  const fetchWasmExecSource =
    options.fetchWasmExecSource ?? defaultFetchWasmExecSource;
  const fetchWasmBytes = options.fetchWasmBytes ?? defaultFetchWasmBytes;

  const wasmExecSource = await fetchWasmExecSource();
  // wasm_exec.js assigns `globalThis.Go = class {...}`, and the `sff`
  // module's own copy assigns the same global: the constructor is read
  // right after executing this source, before any await, so a concurrent
  // `sff` instantiation can never hand this module the other one's `Go`.
  new Function(wasmExecSource)();
  const Go = (globalThis as unknown as { Go: new () => GoRuntime }).Go;
  const go = new Go();

  const wasmBytes = await fetchWasmBytes();
  const { instance } = await WebAssembly.instantiate(
    wasmBytes as BufferSource,
    go.importObject,
  );

  // Not awaited: Go's main() registers OpenKakutouLifebar synchronously
  // before blocking forever in select{} — awaiting go.run would hang.
  go.run(instance);
}

function ensureGoRuntimeReady(options: LifebarBridgeOptions): Promise<void> {
  if (!readyPromise) {
    readyPromise = instantiateGoRuntime(options).catch((err: unknown) => {
      // Allow a later call to retry instead of staying stuck on a
      // permanently rejected memoized promise.
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

/** Resets the memoized WASM instantiation. Test-only. */
export function resetLifebarBridgeForTests(): void {
  readyPromise = null;
}

/** A lifebar file's raw sections and entries, or a descriptive error instead of throwing. */
export type LifebarDocumentResult =
  | { ok: true; document: LifebarDocument }
  | { ok: false; error: string };

/**
 * Reads a lifebar `.def` file's raw sections and entries from its bytes via
 * the shared `lifebar` WASM module (which follows Ikemen GO's reading
 * rules). Every section is returned, recognized or not.
 *
 * A failure to bring the WASM module itself up (assets not downloaded, a
 * network error) is a different failure from a module-reported error and is
 * not part of the return type: it rejects.
 */
export async function readLifebarDocument(
  defBytes: Uint8Array,
  options: LifebarBridgeOptions = {},
): Promise<LifebarDocumentResult> {
  await ensureGoRuntimeReady(options);

  const raw = getOpenKakutouLifebar().document(defBytes);

  if (raw.error !== null) {
    return { ok: false, error: raw.error };
  }
  if (raw.document === null) {
    return {
      ok: false,
      error:
        "OpenKakutouLifebar.document returned neither a document nor an error",
    };
  }

  return { ok: true, document: JSON.parse(raw.document) as LifebarDocument };
}

/** The bytes of a lifebar `.def` file with the document's changes, or the library's refusal message. */
export type LifebarWriteResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; error: string };

/**
 * Writes `document` over `source` (the file's original bytes, empty for a
 * new lifebar) via the shared `lifebar` WASM module: every byte the document
 * did not change is kept, an entry/section with `line: 0` is added, one
 * missing from the document is removed. The module refuses an edit Ikemen GO
 * would read differently (a value holding a line break, say): that comes back
 * as `{ok: false, error}`, while a failure to bring the module up rejects,
 * as `readLifebarDocument` does.
 */
export async function writeLifebarDefinition(
  source: Uint8Array,
  document: LifebarDocument,
  options: LifebarBridgeOptions = {},
): Promise<LifebarWriteResult> {
  await ensureGoRuntimeReady(options);

  const raw = getOpenKakutouLifebar().write(source, JSON.stringify(document));

  if (raw.error !== null) {
    return { ok: false, error: raw.error };
  }
  if (raw.def === null) {
    return {
      ok: false,
      error: "OpenKakutouLifebar.write returned neither a file nor an error",
    };
  }

  return { ok: true, bytes: raw.def };
}
