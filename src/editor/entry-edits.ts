// An edit of one entry as a step of the shared undo history. The field has
// already written the new value into the document; the step re-applies it on
// redo (the stack runs it on push too) and puts the old one back on undo, and tells whoever shows the
// document (the preview, the fields, the unsaved mark) after each of them.
// See .vibe/decisions/007-undo-redo-scoped-to-current-document-shortcut-deferred.md
// for why each commit is its own history entry.
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  notifyLifebarDocumentChanged,
} from "../document/lifebar-document-store.ts";

function setValue(
  sectionIndex: number,
  entryIndex: number,
  value: string,
): void {
  const section = getLifebarDocument()?.document.sections[sectionIndex];
  const entry = section?.entries[entryIndex];
  if (entry === undefined) return;
  entry.value = value;
  notifyLifebarDocumentChanged();
}

export function commitEntryEdit(
  sectionIndex: number,
  entryIndex: number,
  oldValue: string,
  newValue: string,
): void {
  commandStack.push({
    do: () => setValue(sectionIndex, entryIndex, newValue),
    undo: () => setValue(sectionIndex, entryIndex, oldValue),
  });
}
