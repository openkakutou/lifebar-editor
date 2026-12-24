// The lifebar `.def`-style file's data model: the shape of the shared
// `lifebar` library's Document JSON (read by `OpenKakutouLifebar.document`,
// handed back to `OpenKakutouLifebar.write`), see
// .vibe/decisions/014-lifebar-read-write-through-shared-library.md. It stays
// generic and unevaluated -- an ordered list of sections, each an ordered
// list of raw key/value entries -- as ordered arrays, never a `Record`/`Map`,
// so a duplicate section name or key (a real authoring pattern in
// hand-edited MUGEN files) is never collapsed. `line: 0` marks a section or
// entry to add on write; the library removes an original one missing from
// the document and refuses to move one.

/** One `key = value` line within a section, in original casing, unevaluated. */
export interface LifebarEntry {
  key: string;
  value: string;
  /** 1-indexed source line this entry was read from; 0 for an entry to add. */
  line: number;
  /** On an entry to add: the source line of the entry it follows (see `Write`), omitted to go last. */
  after?: number;
}

/** One `[Section Name]` block and the entries found inside it, in file order. */
export interface LifebarSection {
  name: string;
  entries: LifebarEntry[];
  /** 1-indexed source line the section's own header was read from; 0 for a section to add. */
  line: number;
  /** On a section to add: lines that are no `key = value`, written as they are after its entries (the frames of an action). */
  lines?: string[];
}

/** A lifebar file's every section, in the order they appear. */
export interface LifebarDocument {
  sections: LifebarSection[];
}
