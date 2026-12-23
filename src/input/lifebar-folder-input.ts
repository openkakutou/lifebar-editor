// Adapted from lifebar-viewer-web v0.14.0 (src/input/lifebar-folder-input.ts): reads the whole document and keeps the file's bytes, see .vibe/decisions/015.
// Combines candidate detection (candidate-files.ts) with reading and
// parsing (../lifebar/read.ts) into the folder-input pipeline: resolve
// which candidate file to use (auto-pick if there's exactly one, otherwise
// ask), then read and parse it. Mirrors `lifebar-editor`'s own single-file
// `lifebar-file-input.ts` shape, extended with the candidate-resolution
// step this app's folder-only input needs.
import type { LifebarDocument } from "../lifebar/document.ts";
import {
  type LifebarBridgeOptions,
  readLifebarDocument,
} from "../wasm/lifebar-bridge.ts";
import { findCandidateLifebarFiles } from "./candidate-files.ts";
import type { GatheredFile } from "./folder-entries.ts";
import { readFileAsBytes } from "./sprite-sheet-folder-input.ts";

export type CandidateResolution =
  | { status: "no-files" }
  | { status: "no-candidate" }
  | { status: "success"; entry: GatheredFile }
  | { status: "needs-selection"; candidates: GatheredFile[] };

function isFightDef(candidate: GatheredFile): boolean {
  return candidate.file.name.toLowerCase() === "fight.def";
}

function folderDepth(candidate: GatheredFile): number {
  return candidate.relativePath.split("/").length;
}

/**
 * The lifebar of a folder that holds several `.def` files (fonts, a
 * character select screen, ...): the one `fight.def`, the name both MUGEN
 * and Ikemen GO give it, nearest the top of the folder. `null` when there is
 * none, or when two share the nearest level.
 */
function findNearestFightDef(
  candidates: readonly GatheredFile[],
): GatheredFile | null {
  const fightDefs = candidates.filter(isFightDef);
  if (fightDefs.length === 0) {
    return null;
  }
  const nearestDepth = Math.min(...fightDefs.map(folderDepth));
  const nearest = fightDefs.filter((f) => folderDepth(f) === nearestDepth);
  if (nearest.length !== 1) {
    return null;
  }
  return nearest[0];
}

/**
 * Decides what to do with the files gathered from a folder selection: none
 * gathered at all, none matching the `.def` heuristic, exactly one match or
 * one `fight.def` nearer the top than any other (auto-load), or several (the
 * caller must ask the user to pick one, the `fight.def` files listed first).
 */
export function resolveCandidates(
  files: readonly GatheredFile[],
): CandidateResolution {
  if (files.length === 0) {
    return { status: "no-files" };
  }
  const candidates = findCandidateLifebarFiles(files);
  if (candidates.length === 0) {
    return { status: "no-candidate" };
  }
  if (candidates.length === 1) {
    return { status: "success", entry: candidates[0] };
  }
  const fightDef = findNearestFightDef(candidates);
  if (fightDef !== null) {
    return { status: "success", entry: fightDef };
  }
  const others = candidates.filter((c) => !isFightDef(c));
  return {
    status: "needs-selection",
    candidates: [...candidates.filter(isFightDef), ...others],
  };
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

export interface LifebarFolderInputOptions {
  /** Reads a File's bytes. Defaults to `readFileAsBytes`; injectable for testing. */
  readFileBytes?: (file: File) => Promise<Uint8Array>;
  /** Forwarded to the lifebar WASM bridge; injectable for testing. */
  bridgeOptions?: LifebarBridgeOptions;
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
    return {
      status: "read-error",
      fileName,
      message: err instanceof Error ? err.message : String(err),
    };
  }

  let parsed: Awaited<ReturnType<typeof readLifebarDocument>>;
  try {
    parsed = await readLifebarDocument(bytes, options.bridgeOptions);
  } catch (err) {
    // The lifebar WASM module itself could not be brought up.
    return {
      status: "parse-error",
      fileName,
      message: err instanceof Error ? err.message : String(err),
    };
  }
  if (!parsed.ok) {
    return { status: "parse-error", fileName, message: parsed.error };
  }
  return {
    status: "success",
    fileName,
    relativePath: entry.relativePath,
    document: parsed.document,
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
