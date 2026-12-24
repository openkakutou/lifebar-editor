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
import { describeKey } from "./key-schema.ts";

/**
 * Where a new key goes in a section's entries: after the last key of the same
 * owner and group, else after the owner's last key, else at the end.
 */
export function insertionIndex(
  sectionName: string,
  entries: readonly LifebarEntry[],
  owner: string | null,
  group: string,
): number {
  let afterGroup = -1;
  let afterOwner = -1;
  entries.forEach((entry, index) => {
    const info = describeKey(sectionName, entry.key);
    if (info === null || info.owner !== owner) return;
    afterOwner = index;
    if (info.group === group) afterGroup = index;
  });
  if (afterGroup >= 0) return afterGroup + 1;
  if (afterOwner >= 0 && owner !== null) return afterOwner + 1;
  return entries.length;
}

/** The source line a line added after `previous` follows: its own, or the one the line before it follows. */
function lineFollowed(previous: LifebarEntry | undefined): number | undefined {
  if (previous === undefined) return undefined;
  if (previous.line !== 0) return previous.line;
  return previous.after;
}

/**
 * Writes `key = value` at index `at` of the section's entries (see
 * `insertionIndex`), naming the line it follows, as one undo step. At index 0
 * no line is followed, so it goes last in the file and in the entries.
 */
export function addEntry(
  sectionIndex: number,
  at: number,
  key: string,
  value: string,
): void {
  const section = getLifebarDocument()?.document.sections[sectionIndex];
  if (section === undefined) return;
  const after = lineFollowed(section.entries[at - 1]);
  const entry: LifebarEntry = { key, value, line: 0 };
  let place = section.entries.length;
  if (after !== undefined) {
    entry.after = after;
    place = Math.min(Math.max(at, 0), section.entries.length);
  }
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
