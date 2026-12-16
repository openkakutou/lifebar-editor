---
date: 2026-12-16
status: accepted
---
# Lifebar read and write go through the shared `lifebar` library

**Context:** The app had its own TypeScript parser and serializer (decisions `002`, `005`) and a Go port of them in `desktop/internal/lifebar` (decision `013`). The shared `openkakutou/lifebar` Go library (backlog item 018, org roadmap decision `046`) now reads a lifebar following Ikemen GO's rules and writes edits over the original bytes, shipped as a WASM module (pinned `v0.9.0`).

**Decision:** `src/wasm/lifebar-bridge.ts` wraps `OpenKakutouLifebar.document` and `OpenKakutouLifebar.write`, ported from `lifebar-viewer-web`. `src/lifebar/` keeps the data model types only (the library's Document JSON, `line: 0` = to add). The loaded document keeps the original bytes (`LifebarEditorDocument.source`, empty for a wizard lifebar) and save writes the document over them. A module start failure is a `parse-error` on load and an error status on save; a refused write is a blocking status carrying the library's message, with no download and the document not marked saved. The `;` check of `export-validation.ts` stays a blocking problem, reported earlier and translated per entry. The elements editor commits a text value trimmed of surrounding whitespace, as Ikemen GO reads it, because the library refuses a value that would not read back as written; a commit whose trimmed value equals the current one is not a change.

This decision supersedes:
- `002`: its parser and its error scope. Its ordered-array data model stays, now the library's Document.
- `005`: its round-trip definition (semantic fidelity), now byte-preserving writes. Its blocking/warning export gate stays.
- `013`: its premise. `desktop/internal/lifebar` is no longer mirrored from a TypeScript parser; it stays frozen as it is, per roadmap decision `047`.

**Reason:** One reading of the format, the one that follows Ikemen GO, instead of two that can disagree. Saving an unmodified lifebar gives the same bytes and an edit changes only the edited lines, which the old parser could not do (it dropped comments and spacing). A file the old parser refused (an unclosed `[` header line) now loads, because the library ignores it with its lines like Ikemen GO. Observed with v0.9.0: a stray line is read as a key with an empty value only when a space or tab comes before any `=`; a lone word is skipped. CI downloads the library before Test/Build and in the visual job.

**Rejected alternatives:**
- *Keeping the TypeScript parser next to the library* — two readings of one format, which can disagree with Ikemen GO.
