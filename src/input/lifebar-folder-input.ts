// Combines candidate detection (which gathered file is the lifebar's own
// `.def`-style file) with reading it: the bytes are handed to the shared
// `lifebar` WASM library through ../wasm/lifebar-bridge.ts, which reads the
// document the way Ikemen GO does — see backlog item 011 for why folder
// selection is now the only way to reach a lifebar file on this app's web
// build, and .vibe/decisions/014-lifebar-read-write-through-shared-library.md
// for the library. Mirrors `lifebar-viewer-web`'s own
// `src/input/lifebar-folder-input.ts` (same domain, same candidate-resolution
// shape), minus that app's `warnings` field. The original bytes are returned
// next to the document: saving writes the edits back over them.
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  type LifebarBridgeOptions,
  readLifebarDocument,
} from "../wasm/lifebar-bridge.ts";
import type { GatheredFile } from "./folder-entries.ts";

export type CandidateResolution =
  | { status: "no-files" }
  | { status: "no-candidate" }
  | { status: "success"; entry: GatheredFile }
  | { status: "needs-selection"; candidates: GatheredFile[] };

function isCandidateLifebarFile(gathered: GatheredFile): boolean {
  return gathered.file.name.toLowerCase().endsWith(".def");
}

/**
 * Decides what to do with the files gathered from a folder selection: none
 * gathered at all, none matching the `.def` heuristic, exactly one match
 * (auto-load), or several (the caller must ask the user to pick one).
 */
export function resolveCandidates(
  files: readonly GatheredFile[],
): CandidateResolution {
  if (files.length === 0) {
    return { status: "no-files" };
  }
  const candidates = files.filter(isCandidateLifebarFile);
  if (candidates.length === 0) {
    return { status: "no-candidate" };
  }
  if (candidates.length === 1) {
    return { status: "success", entry: candidates[0] };
  }
  return { status: "needs-selection", candidates };
}

export type LifebarFolderInputResult =
  | {
      status: "success";
      fileName: string;
      relativePath: string;
      document: LifebarDocument;
      /** The file's original bytes, which a save writes the edits over. */
      source: Uint8Array;
    }
  | { status: "no-files" }
  | { status: "no-candidate" }
  | { status: "needs-selection"; candidates: GatheredFile[] }
  | { status: "read-error"; fileName: string; message: string }
  | { status: "parse-error"; fileName: string; message: string };

/**
 * Reads a File's bytes via `FileReader` rather than `Blob#arrayBuffer()` —
 * the pinned jsdom version's `Blob` implementation is incomplete, the same
 * real-browser/jsdom parity reason every other OpenKakutou app's file
 * input uses `FileReader` instead.
 */
export function readFileAsBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (result instanceof ArrayBuffer) {
        resolve(new Uint8Array(result));
      } else {
        reject(new Error("FileReader did not return an ArrayBuffer"));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("failed to read file"));
    };
    reader.readAsArrayBuffer(file);
  });
}

export interface LifebarFolderInputOptions {
  /** Reads a File's bytes. Defaults to `readFileAsBytes`; injectable for testing. */
  readFileBytes?: (file: File) => Promise<Uint8Array>;
  /** Forwarded to the lifebar WASM bridge; injectable for testing. */
  bridgeOptions?: LifebarBridgeOptions;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Reads and parses a single already-chosen candidate entry. */
export async function loadLifebarFromChosenEntry(
  entry: GatheredFile,
  options: LifebarFolderInputOptions = {},
): Promise<LifebarFolderInputResult> {
  const readFileBytes = options.readFileBytes ?? readFileAsBytes;
  const fileName = entry.file.name;

  let bytes: Uint8Array;
  try {
    bytes = await readFileBytes(entry.file);
  } catch (err) {
    return { status: "read-error", fileName, message: errorMessage(err) };
  }

  let read: Awaited<ReturnType<typeof readLifebarDocument>>;
  try {
    read = await readLifebarDocument(bytes, options.bridgeOptions);
  } catch (err) {
    // The lifebar WASM module itself could not be brought up.
    return { status: "parse-error", fileName, message: errorMessage(err) };
  }
  if (!read.ok) {
    return { status: "parse-error", fileName, message: read.error };
  }
  return {
    status: "success",
    fileName,
    relativePath: entry.relativePath,
    document: read.document,
    source: bytes,
  };
}

/**
 * Resolves which candidate to use among the files gathered from a folder
 * selection, then — only once a single candidate is settled — reads and
 * parses it. `no-files`/`no-candidate`/`needs-selection` short-circuit
 * without reading anything.
 */
export async function loadLifebarFromFolderFiles(
  files: readonly GatheredFile[],
  options: LifebarFolderInputOptions = {},
): Promise<LifebarFolderInputResult> {
  const resolution = resolveCandidates(files);
  if (resolution.status !== "success") {
    return resolution;
  }
  return loadLifebarFromChosenEntry(resolution.entry, options);
}
