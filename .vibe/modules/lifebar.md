# Module: lifebar
**Role:** The MUGEN/Ikemen GO lifebar `.def`-style format's data model, types only — ordered sections, each an ordered list of raw key/value entries — which is the shared `lifebar` library's Document JSON shape. Reading and writing go through `modules/wasm.md` (`.vibe/decisions/014`). `line: 0` marks a section/entry to add on write.
**Files:** `src/lifebar/document.ts`
**Exports:** `LifebarDocument`, `LifebarSection`, `LifebarEntry`
**Depends on:** none
