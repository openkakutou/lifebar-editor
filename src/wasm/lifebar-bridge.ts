// Bridge to the shared `lifebar` WASM module (github.com/openkakutou/lifebar):
// loads its `wasm_exec.js`, instantiates `lifebar.wasm`, and exposes typed
// wrappers around the global `OpenKakutouLifebar.document` (read),
// `OpenKakutouLifebar.write` (save) and
// `OpenKakutouLifebar.loadSpriteSheet`/`.resolveSprites` (sprite sheets)
// calls. It is the app's only WASM bridge: one module, one memoized
// readiness state, default assets in `public/wasm/lifebar/`. Every export
// of this module recovers an internal error into its usual result with an
// `error` message (see its `cmd/wasm/main.go`), so a wrapper never gets
// `undefined` or `null` instead of its result. See
// .vibe/decisions/014-lifebar-read-write-through-shared-library.md.
// Copied from `lifebar-viewer-web` (v0.14.0), plus `write` (see .vibe/decisions/015).
import type { LifebarDocument } from "../lifebar/document.ts";
import type { SpriteGroup } from "./types.ts";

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

/** The `{spriteGroups, error}` shape returned synchronously by `OpenKakutouLifebar.loadSpriteSheet`. */
interface RawLoadSpriteSheetResult {
  spriteGroups: string | null;
  error: string | null;
}

/** The `{pixels, width, height, error}` shape returned per request by `OpenKakutouLifebar.resolveSprites`. */
interface RawSpriteResult {
  pixels: Uint8Array | null;
  width: number;
  height: number;
  error: string | null;
}

/** One file the lifebar names that the library could not load. */
export interface ViewFileProblem {
  key: string;
  name: string;
  error: string;
  refusesLifebar: boolean;
}

/** What the library says of the lifebar it opened for composing. */
export interface ViewInfo {
  /** The path, among the files given, of the sheet the list's sprites are in. */
  sheet: string;
  /** Whether the lifebar draws its own round calls. */
  calls: boolean;
  /** [Info] mugenversion and ikemenversion as written, and the ticks a host adds to the start of the KO, double KO and time over calls for this lifebar. */
  mugenVersion: string;
  ikemenVersion: string;
  finishCallDelay: number;
  problems: ViewFileProblem[];
}

interface RawOpenViewResult {
  view: number | null;
  info: string | null;
  error: string | null;
}

interface RawComposeViewResult {
  list: string | null;
  error: string | null;
}

interface RawCloseViewResult {
  closed: boolean | null;
  error: string | null;
}

interface OpenKakutouLifebarGlobal {
  write(defBytes: Uint8Array, documentJSON: string): RawWriteResult;
  openView(
    defPath: string,
    files: Record<string, Uint8Array>,
  ): RawOpenViewResult;
  composeView(
    view: number,
    stateJson: string,
    tick: number,
  ): RawComposeViewResult;
  viewGlyph(
    view: number,
    font: number,
    bank: number,
    codepoint: number,
  ): RawSpriteResult;
  openViewWith(
    defPath: string,
    files: Record<string, Uint8Array>,
    optionsJSON: string,
  ): RawOpenViewResult;
  viewFonts(view: number): { fonts: string | null; error: string | null };
  viewSample(
    view: number,
    font: number,
    bank: number,
    text: string,
  ): {
    glyphs: string | null;
    width: number | null;
    height: number | null;
    error: string | null;
  };
  closeView(view: number): RawCloseViewResult;
  loadSpriteSheet(sffBytes: Uint8Array): RawLoadSpriteSheetResult;
  resolveSprites(
    sffBytes: Uint8Array,
    requests: readonly (readonly [number, number])[],
    overrideBytes: Uint8Array | null,
  ): RawSpriteResult[];
  document(defBytes: Uint8Array): RawDocumentResult;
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
  // wasm_exec.js assigns `globalThis.Go = class {...}` itself, so executing
  // its source as a function body works the same in a real browser and
  // under jsdom/Node.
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

/** One sprite sheet's metadata, or a descriptive error instead of throwing. */
export type SpriteSheetResult =
  | { ok: true; spriteGroups: SpriteGroup[] }
  | { ok: false; error: string };

/**
 * Loads a sprite sheet's metadata (size, axis, palette index; never pixels)
 * from raw `.sff` file bytes via the `lifebar` WASM module, returning a
 * typed result instead of throwing on malformed/missing input.
 *
 * A failure to bring the WASM module itself up (missing/not-yet-downloaded
 * `public/wasm/lifebar/` assets, a network error) is a different failure
 * mode from a WASM-reported parse error, and is not represented in this
 * function's return type: it rejects instead, same as `ensureGoRuntimeReady`'s
 * own fetch effects. Callers that need to distinguish "the module couldn't
 * even start" from "the module ran and reported a bad file" should catch
 * around this call.
 */
export async function loadSpriteSheet(
  sffBytes: Uint8Array,
  options: LifebarBridgeOptions = {},
): Promise<SpriteSheetResult> {
  await ensureGoRuntimeReady(options);

  const raw = getOpenKakutouLifebar().loadSpriteSheet(sffBytes);

  if (raw.error !== null) {
    return { ok: false, error: raw.error };
  }
  if (raw.spriteGroups === null) {
    return {
      ok: false,
      error:
        "OpenKakutouLifebar.loadSpriteSheet returned neither sprite groups nor an error",
    };
  }

  const spriteGroups = JSON.parse(raw.spriteGroups) as SpriteGroup[];
  return { ok: true, spriteGroups };
}

/** One decoded sprite's pixels, or a descriptive error instead of throwing. */
export type SpritePixelResult =
  | { ok: true; pixels: Uint8Array; width: number; height: number }
  | { ok: false; error: string };

function spritePixelResult(entry: RawSpriteResult): SpritePixelResult {
  if (entry.error !== null || entry.pixels === null) {
    return {
      ok: false,
      error:
        entry.error ??
        "OpenKakutouLifebar returned neither pixels nor an error",
    };
  }
  return {
    ok: true,
    pixels: entry.pixels,
    width: entry.width,
    height: entry.height,
  };
}

function spritePixelResults(
  raw: RawSpriteResult[],
  requestCount: number,
): SpritePixelResult[] {
  const answerHasOneEntryPerRequest = raw.length === requestCount;
  if (!answerHasOneEntryPerRequest) {
    const error =
      raw[0]?.error ??
      "OpenKakutouLifebar.resolveSprites answered with the wrong number of results";
    return Array.from(
      { length: requestCount },
      (): SpritePixelResult => ({ ok: false, error }),
    );
  }
  return raw.map(spritePixelResult);
}

const MODULE_NOT_UP = "the lifebar module is not loaded";

/** The module's global once it is up, `null` before. */
function readyBridge(): OpenKakutouLifebarGlobal | null {
  const bridge = (
    globalThis as unknown as {
      OpenKakutouLifebar?: OpenKakutouLifebarGlobal;
    }
  ).OpenKakutouLifebar;
  return bridge ?? null;
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/** An opened lifebar view, or a descriptive error instead of throwing. */
export type OpenViewResult =
  | { ok: true; view: number; info: ViewInfo }
  | { ok: false; error: string };

/**
 * Opens a lifebar to compose: `files` is every file of the lifebar's folder
 * the library may read (the `.def`, its sheet, fonts), as bytes by path, and
 * `defPath` the path of the lifebar file among them. The view is held by the
 * module under the returned handle until `closeLifebarView`.
 *
 * Unlike the older reading calls, a module that cannot be brought up is an
 * `error` here too: the preview shows it as its own state.
 */
export async function openLifebarView(
  defPath: string,
  files: Record<string, Uint8Array>,
  options: LifebarBridgeOptions = {},
  screenpack?: readonly [number, number],
): Promise<OpenViewResult> {
  try {
    await ensureGoRuntimeReady(options);
    const library = getOpenKakutouLifebar();
    // The size of the screenpack a lifebar with no localcoord of its own takes.
    const raw =
      screenpack === undefined
        ? library.openView(defPath, files)
        : library.openViewWith(
            defPath,
            files,
            JSON.stringify({ motifLocalcoord: screenpack }),
          );
    if (raw.error !== null) return { ok: false, error: raw.error };
    if (raw.view === null || raw.info === null) {
      return {
        ok: false,
        error:
          "OpenKakutouLifebar.openView returned neither a view nor an error",
      };
    }
    return {
      ok: true,
      view: raw.view,
      info: JSON.parse(raw.info) as ViewInfo,
    };
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/** The draw list of a state at a tick, as the library's compact JSON, or an error. */
export type ComposeViewResult =
  | { ok: true; list: string }
  | { ok: false; error: string };

/** Composes the list of `stateJson` (the library's `view.State`) at `tick`, never throwing. */
export function composeLifebarView(
  view: number,
  stateJson: string,
  tick: number,
): ComposeViewResult {
  const bridge = readyBridge();
  if (bridge === null) return { ok: false, error: MODULE_NOT_UP };
  try {
    const raw = bridge.composeView(view, stateJson, tick);
    if (raw.error !== null) return { ok: false, error: raw.error };
    if (raw.list === null) {
      return {
        ok: false,
        error:
          "OpenKakutouLifebar.composeView returned neither a list nor an error",
      };
    }
    return { ok: true, list: raw.list };
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/** The pixels of one glyph of one of the lifebar's fonts, never throwing. */
export function readViewGlyph(
  view: number,
  font: number,
  bank: number,
  codepoint: number,
): SpritePixelResult {
  const bridge = readyBridge();
  if (bridge === null) return { ok: false, error: MODULE_NOT_UP };
  try {
    return spritePixelResult(bridge.viewGlyph(view, font, bank, codepoint));
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/** A font the view draws: its own measures, how many banks and characters it holds. */
export interface ViewFont {
  number: number;
  size: [number, number];
  spacing: [number, number];
  offset: [number, number];
  banks: number;
  spriteBanks: boolean;
  glyphs: number;
  /** The library draws it in place of one of the game's own fonts: the cell is the game's, the glyphs are not. */
  standIn?: boolean;
}

export type ListViewFontsResult =
  | { ok: true; fonts: ViewFont[] }
  | { ok: false; error: string };

/** The fonts a view draws (a TrueType font or one that failed to load is not among them), never throwing. */
export function listViewFonts(view: number): ListViewFontsResult {
  const bridge = readyBridge();
  if (bridge === null) return { ok: false, error: MODULE_NOT_UP };
  try {
    const raw = bridge.viewFonts(view);
    if (raw.error !== null) return { ok: false, error: raw.error };
    if (raw.fonts === null) {
      return {
        ok: false,
        error:
          "OpenKakutouLifebar.viewFonts returned neither fonts nor an error",
      };
    }
    return { ok: true, fonts: JSON.parse(raw.fonts) as ViewFont[] };
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/** One glyph of a sample: a character's code point and where its pixels start. */
export interface SampleGlyph {
  r: number;
  x: number;
  y: number;
}

export type SampleViewTextResult =
  | { ok: true; glyphs: SampleGlyph[]; width: number; height: number }
  | { ok: false; error: string };

/** Where the glyphs of `text` go in a font of the view, as the lifebar prints a text, never throwing. */
export function sampleViewText(
  view: number,
  font: number,
  bank: number,
  text: string,
): SampleViewTextResult {
  const bridge = readyBridge();
  if (bridge === null) return { ok: false, error: MODULE_NOT_UP };
  try {
    const raw = bridge.viewSample(view, font, bank, text);
    if (raw.error !== null) return { ok: false, error: raw.error };
    if (raw.glyphs === null || raw.width === null || raw.height === null) {
      return {
        ok: false,
        error:
          "OpenKakutouLifebar.viewSample returned neither a sample nor an error",
      };
    }
    return {
      ok: true,
      glyphs: JSON.parse(raw.glyphs) as SampleGlyph[],
      width: raw.width,
      height: raw.height,
    };
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/** Forgets an opened view, never throwing. */
export function closeLifebarView(
  view: number,
): { ok: true } | { ok: false; error: string } {
  const bridge = readyBridge();
  if (bridge === null) return { ok: false, error: MODULE_NOT_UP };
  try {
    const raw = bridge.closeView(view);
    if (raw.error !== null) return { ok: false, error: raw.error };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: messageOf(err) };
  }
}

/**
 * Decodes sprites' actual on-screen pixels (flat RGBA, straight alpha) from
 * raw `.sff` file bytes, without waiting, for a painter that runs once the
 * module is up (a view is open): an error for each request before that, never
 * throwing. `requests` is a list of `[group, image]` pairs; the answer has
 * one result per request, in order. `sffBytes` goes to the library whole at
 * each call (the sheet is read again each time), so ask for sprites together.
 * When the module hits an internal error it answers with a single error
 * entry: every request then gets that error.
 */
export function resolveLoadedSprites(
  sffBytes: Uint8Array,
  requests: readonly (readonly [number, number])[],
): SpritePixelResult[] {
  const bridge = readyBridge();
  if (bridge === null) {
    return requests.map(
      (): SpritePixelResult => ({
        ok: false,
        error: MODULE_NOT_UP,
      }),
    );
  }
  try {
    return spritePixelResults(
      bridge.resolveSprites(sffBytes, requests, null),
      requests.length,
    );
  } catch (err) {
    const error = messageOf(err);
    return requests.map((): SpritePixelResult => ({ ok: false, error }));
  }
}

/**
 * Decodes sprites' on-screen pixels like `resolveLoadedSprites`, but brings
 * the module up first and can recolor the whole batch with an external `.act`
 * palette (`overridePaletteBytes`, `null` for each sprite's own). The sprite
 * browser asks through it.
 */
export async function resolveSpritePixels(
  sffBytes: Uint8Array,
  requests: readonly (readonly [number, number])[],
  overridePaletteBytes: Uint8Array | null,
  options: LifebarBridgeOptions = {},
): Promise<SpritePixelResult[]> {
  await ensureGoRuntimeReady(options);
  const raw = getOpenKakutouLifebar().resolveSprites(
    sffBytes,
    requests,
    overridePaletteBytes,
  );
  return spritePixelResults(raw, requests.length);
}
