// Moving an element of the preview in the document: while a drag runs, the
// element's `pos` shows each position in the document (and so in the fields and
// the preview) with no undo step; the release makes the whole drag one step,
// whose undo puts the position back as it was before the drag. A drag cancelled
// or brought back to where it began leaves the document and the history as
// they were.
import {
  getLifebarDocument,
  notifyLifebarDocumentChanged,
} from "../document/lifebar-document-store.ts";
import type { DragSession } from "../preview/preview-drag.ts";
import { commitEntryEdit } from "./entry-edits.ts";
import { findPositionEntry, shiftPosition } from "./reposition.ts";

/** Starts moving the element of that section (that player's half), `null` when its position cannot be moved by a drag. */
export function beginElementMove(
  sectionIndex: number,
  player: 1 | 2 | 3 | 4 | null,
): DragSession | null {
  const loaded = getLifebarDocument();
  if (loaded === null) return null;
  const entryIndex = findPositionEntry(loaded.document, sectionIndex, player);
  if (entryIndex === null) return null;
  const entry = loaded.document.sections[sectionIndex].entries[entryIndex];
  const original = entry.value;
  if (shiftPosition(original, 0, 0) === null) return null;

  function show(value: string): void {
    entry.value = value;
    notifyLifebarDocumentChanged();
  }

  return {
    move(dx, dy) {
      const moved = shiftPosition(original, dx, dy);
      if (moved === null) return;
      show(moved);
    },
    commit() {
      const final = entry.value;
      if (final === original) return;
      // The step runs its own `do` when pushed: start from the value before the drag.
      entry.value = original;
      commitEntryEdit(sectionIndex, entryIndex, original, final);
    },
    cancel() {
      if (entry.value === original) return;
      show(original);
    },
  };
}

/** Moves the element by `step` as one undo step; `false` when it cannot be moved. */
export function nudgeElement(
  sectionIndex: number,
  player: 1 | 2 | 3 | 4 | null,
  step: { dx: number; dy: number },
): boolean {
  const session = beginElementMove(sectionIndex, player);
  if (session === null) return false;
  session.move(step.dx, step.dy);
  session.commit();
  return true;
}
