// The in-memory representation of the currently loaded lifebar file: the
// document read from it, the file name it came from and the file's original
// bytes (which a save writes the edits over). The single place later
// editor screens (the elements/sprite-assignment editor, item 004; save/
// export, item 005; the New Lifebar Wizard, item 006) read from — the form
// backlog item 002's last acceptance criterion ("exposed in a form...can
// consume") means in code.
//
// A plain module-level variable with a test-only reset, the same shape
// `character-editor`'s own `character-document.ts` already established for
// the same kind of in-process, no-external-effect state.
import type { GatheredFile } from "../input/folder-entries.ts";
import type { LifebarDocument } from "../lifebar/document.ts";

/** The folder a lifebar was loaded from: what opens it for the preview and carries its sprite sheet. */
export interface LifebarFolder {
  /** The lifebar file's path among `files`. */
  relativePath: string;
  files: readonly GatheredFile[];
}

export interface LifebarEditorDocument {
  fileName: string;
  document: LifebarDocument;
  /** The file's original bytes; empty for a lifebar created by the wizard. Never edited, so never part of the dirty check. */
  source: Uint8Array;
  /** Where the lifebar was loaded from; absent for a lifebar the wizard created. */
  folder?: LifebarFolder;
}

let current: LifebarEditorDocument | null = null;
// A snapshot of `current.document`, taken whenever it was last known
// "clean" (just loaded, just created by the New Lifebar Wizard, or just
// saved) — see backlog item 006 and
// .vibe/decisions/006-new-lifebar-wizard-defaults-and-unsaved-changes-guard.md.
// Comparing against a snapshot (rather than a boolean flipped by
// elements-editor.ts's own onEntryChange callback) means only an actual
// value difference counts as "unsaved" — a no-op edit, or one reverted
// back to its original value, never flags the document dirty.
let cleanSnapshot: string | null = null;
const listeners = new Set<() => void>();

/** Calls `listener` whenever the document is replaced, edited (see `notifyLifebarDocumentChanged`) or saved. Returns the function that stops it. */
export function onLifebarDocumentChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tells the listeners the current document was edited in place (an edit, an undo or a redo). */
export function notifyLifebarDocumentChanged(): void {
  for (const listener of [...listeners]) listener();
}

/** The currently loaded lifebar file, or `null` before any file loads successfully. */
export function getLifebarDocument(): LifebarEditorDocument | null {
  return current;
}

/** Replaces the currently loaded lifebar document. Pass `null` to clear it. */
export function setLifebarDocument(doc: LifebarEditorDocument | null): void {
  current = doc;
  cleanSnapshot = doc ? JSON.stringify(doc.document) : null;
  notifyLifebarDocumentChanged();
}

/**
 * Records the present state of `written` — the document a save/export just
 * wrote — as "saved", so `hasUnsavedLifebarChanges` reports clean again
 * without reloading. Does nothing when `written` is no longer the current
 * document: another one replaced it meanwhile and must keep its own state.
 */
export function markLifebarDocumentSaved(written: LifebarEditorDocument): void {
  if (written !== current) return;
  cleanSnapshot = JSON.stringify(written.document);
  notifyLifebarDocumentChanged();
}

/**
 * Whether the currently loaded lifebar has been edited since it was last
 * loaded, created, or saved. `false` when nothing is loaded — there is
 * nothing to lose by starting fresh.
 */
export function hasUnsavedLifebarChanges(): boolean {
  if (current === null) return false;
  return JSON.stringify(current.document) !== cleanSnapshot;
}

/** Resets the in-memory document to its initial (unloaded) state. Test-only. */
export function resetLifebarDocumentForTests(): void {
  current = null;
  cleanSnapshot = null;
  listeners.clear();
}
