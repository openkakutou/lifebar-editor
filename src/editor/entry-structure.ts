// Adding a key a file lacks and removing one it has, as steps of the shared
// undo history. A line added is an entry with `line: 0` (the library writes it
// after the last key line of its section and changes nothing else: the library
// does not place a line elsewhere, so it goes last in the entries too); a line removed
// is an entry taken out, which undo puts back, the very same object, so the
// document is what it was and the file is written as it was.
import { commandStack } from "../document/command-stack-store.ts";
import {
  getLifebarDocument,
  notifyLifebarDocumentChanged,
} from "../document/lifebar-document-store.ts";
import type { LifebarEntry } from "../lifebar/document.ts";

/** Writes `key = value` after the section's last entry, as one undo step. */
export function addEntry(
  sectionIndex: number,
  key: string,
  value: string,
): void {
  const section = getLifebarDocument()?.document.sections[sectionIndex];
  if (section === undefined) return;
  const entry: LifebarEntry = { key, value, line: 0 };
  const place = section.entries.length;
  commandStack.push({
    do: () => {
      section.entries.splice(place, 0, entry);
      notifyLifebarDocumentChanged();
    },
    undo: () => {
      section.entries.splice(place, 1);
      notifyLifebarDocumentChanged();
    },
  });
}

/** Takes the entry out of the section, as one undo step. */
export function removeEntry(sectionIndex: number, entryIndex: number): void {
  const section = getLifebarDocument()?.document.sections[sectionIndex];
  const entry = section?.entries[entryIndex];
  if (section === undefined || entry === undefined) return;
  commandStack.push({
    do: () => {
      section.entries.splice(entryIndex, 1);
      notifyLifebarDocumentChanged();
    },
    undo: () => {
      section.entries.splice(entryIndex, 0, entry);
      notifyLifebarDocumentChanged();
    },
  });
}
