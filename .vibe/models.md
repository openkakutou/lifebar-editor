# Data models

## LifebarDocument / LifebarSection / LifebarEntry
The lifebar file as the shared `lifebar` library's Document JSON: an ordered list of sections, each an ordered list of raw, unevaluated key/value entries. Both lists are arrays, never a `Record`/`Map` — a section name or a key can legitimately repeat in a real file, and arrays preserve both that and file order. See `.vibe/decisions/014-lifebar-read-write-through-shared-library.md` (which keeps the ordered-array model of decision `002`).

| Type | Field | Type | Notes |
|---|---|---|---|
| LifebarDocument | sections | LifebarSection[] | In file order |
| LifebarSection | name | string | Original casing |
| LifebarSection | entries | LifebarEntry[] | In file order |
| LifebarSection | line | number | 1-indexed source line of the section header; `0` = a section to add |
| LifebarEntry | key | string | Original casing |
| LifebarEntry | value | string | Raw, unevaluated |
| LifebarEntry | line | number | 1-indexed source line; `0` = an entry to add |

Defined in: `src/lifebar/document.ts`

## LifebarEditorDocument
The in-memory representation of the currently loaded lifebar file: the document read from it, the file name it came from and the file's original bytes.

| Field | Type | Notes |
|---|---|---|
| fileName | string | |
| document | LifebarDocument | |
| source | Uint8Array | The file's original bytes, which a save writes the document over; empty for a wizard lifebar; never part of the dirty check |

Defined in: `src/document/lifebar-document-store.ts`

## LifebarFolderInputResult
A discriminated-union result instead of thrown exceptions (backlog item 011), built over the `lifebar` bridge's `{ok: true, document} | {ok: false, error}` and adding the folder-gathering and candidate-resolution steps ahead of the file-read step: `{status: "success", fileName, relativePath, document, source} | {status: "no-files"} | {status: "no-candidate"} | {status: "needs-selection", candidates: GatheredFile[]} | {status: "read-error", fileName, message} | {status: "parse-error", fileName, message}`.

Defined in: `src/input/lifebar-folder-input.ts`

## GatheredFile
One file gathered from a folder selection or a dropped folder, plus its path relative to the folder root — the common shape both gathering entry points (`<input webkitdirectory>`'s flat `FileList`, or a recursive `FileSystemDirectoryReader` walk) normalize to.

| Field | Type | Notes |
|---|---|---|
| file | File | |
| relativePath | string | Forward-slash path from the picked/dropped folder's root |

Defined in: `src/input/folder-entries.ts`

## Sprite / SpriteGroup
Mirrors the JSON of the `lifebar` WASM module's `loadSpriteSheet` (the `sff` library's own types) field-for-field: sprite metadata only, never decoded pixel data.

| Type | Field | Type | Notes |
|---|---|---|---|
| SpriteGroup | index | number | |
| SpriteGroup | sprites | Sprite[] | In file order |
| Sprite | group / image | number | Together identify the sprite within the sheet |
| Sprite | width / height | number | Pixel dimensions |
| Sprite | axisX / axisY | number | Pivot point offset from the top-left corner |
| Sprite | palette | number | Reference to the palette this sprite is drawn with |

Defined in: `src/wasm/types.ts`

## SpriteSheetResult / SpritePixelResult
Discriminated-union results from the WASM bridge. `SpriteSheetResult` is `{ok: true, spriteGroups} | {ok: false, error}` for a whole-sheet load. `SpritePixelResult` is `{ok: true, pixels, width, height} | {ok: false, error}`, one per requested sprite in a batched decode call.

Defined in: `src/wasm/lifebar-bridge.ts`

## SpriteSheetInputResult
Wraps `SpriteSheetResult` one layer up, adding the file-read step and distinguishing a WASM-startup failure from a WASM-reported parse error: `{status: "success", fileName, sffBytes, spriteGroups} | {status: "read-error", fileName, message} | {status: "setup-error", fileName, message} | {status: "parse-error", fileName, message}`.

Defined in: `src/input/sprite-sheet-input.ts`

## SffSpriteSheetDocument
The in-memory representation of the currently loaded sprite sheet: its file name, raw bytes (needed for later on-demand pixel decodes when assigning sprites to elements), and decoded metadata.

| Field | Type | Notes |
|---|---|---|
| fileName | string | |
| sffBytes | Uint8Array | |
| spriteGroups | SpriteGroup[] | |

Defined in: `src/document/sff-sprite-sheet-store.ts`

## ParsedSpriteReference / SpriteReferenceStatus
A sprite-reference Entry's value (a `.spr`-suffixed key's `"group, image"` pair), parsed then resolved against a loaded sheet. `ParsedSpriteReference` is the parse-only step: `{status: "unset"} | {status: "malformed", raw} | {status: "parsed", group, image}`. `SpriteReferenceStatus` adds the sheet lookup, the shape the elements editor actually renders from: `{kind: "no-sheet"} | {kind: "unset"} | {kind: "invalid", raw} | {kind: "valid", group, image}`. See `.vibe/decisions/004-spr-suffix-identifies-sprite-reference-entries.md`.

Defined in: `src/editor/sprite-reference.ts`

## ExportProblem
One reason a `LifebarDocument` isn't safe to export as-is, found by `findExportProblems`. `blocking` (a `;` in a value — would silently corrupt on reload) is not overridable; `warning` (an unresolved `.spr` reference) is, via an "Export anyway" action. See `.vibe/decisions/005-save-export-round-trip-and-validation-gate.md`.

| Field | Type | Notes |
|---|---|---|
| sectionName | string | Which section the offending entry is in |
| message | string | Human-readable, names the entry's key |
| severity | "blocking" \| "warning" | Blocking: not overridable. Warning: overridable via "Export anyway" |

Defined in: `src/editor/export-validation.ts`

## Command
A do/undo pair pushed onto `web-ui-kit`'s shared `CommandStack` (item 007). `do` applies a change and is called immediately on push (and again on redo); `undo` reverses it.

| Field | Type | Notes |
|---|---|---|
| do | () => void | Applies the change |
| undo | () => void | Reverses it |
| coalesceKey | string \| undefined | Unused here — every field commit is its own history entry |

Defined in: `@openkakutou/web-ui-kit` (ambient-declared locally in `src/types/web-ui-kit.d.ts` — the installed package ships no `.d.ts` of its own), constructed in `src/main.ts`

## ShortcutAction / ShortcutBinding
An action this app registers with `web-ui-kit`'s shared `ShortcutManager` (item 008): `ShortcutAction` is the registration shape (`id`, `label`, `defaultKey`); `ShortcutBinding` is what `manager.list()` reports back — the action's *live* key (default or user-rebound) plus whether it's still the default.

| Type | Field | Type | Notes |
|---|---|---|---|
| ShortcutAction | id | string | `"save-export"` \| `"undo"` \| `"redo"` in this app |
| ShortcutAction | label | string | Shown in the shortcuts panel |
| ShortcutAction | defaultKey | string | e.g. `"Ctrl+S"` |
| ShortcutBinding | key | string | The current binding, default or rebound |
| ShortcutBinding | isDefault | boolean | `false` once the user has rebound it |

Defined in: `@openkakutou/web-ui-kit` (ambient-declared locally in `src/types/web-ui-kit.d.ts`), registered via `src/shortcuts/app-shortcuts.ts`'s `APP_SHORTCUT_ACTIONS`

## AppShortcutHandlers
The three callbacks `handleAppShortcutKeydown` invokes, one per action this app actually has. Not a persisted model — a plain callback bag a caller (`src/main.ts`) supplies per render, wired straight to `SaveExportHandle.triggerSaveExport`/`UndoRedoControlsHandle.undo`/`.redo`.

| Field | Type | Notes |
|---|---|---|
| onSaveExport | () => void | |
| onUndo | () => void | Not called while focus is in a text field |
| onRedo | () => void | Not called while focus is in a text field |

Defined in: `src/shortcuts/app-shortcuts.ts`

## Status (per-module locale-retranslation descriptor)
Not one shared type — the same tagged-variant shape, defined independently in three files, each describing "what this view's status line currently shows" as data (a kind plus its raw parameters) rather than a pre-formatted string, so a locale change (item 009) can re-format it in the new language without re-reading, re-parsing, or re-exporting. See `.vibe/decisions/009-i18n-integration-approach.md`.

| File | Variants |
|---|---|
| `src/input/lifebar-folder-input-view.ts` | `{kind: "idle"} \| {kind: "reading"} \| {kind: "success", fileName, sectionCount} \| {kind: "needsSelection", count} \| {kind: "error", result, source: "picker" \| "drop"}` — `result` is the `LifebarFolderInputResult` error variant (`no-files`/`no-candidate`/`read-error`/`parse-error`), re-formatted per variant and per drop-vs-picker source |
| `src/input/sprite-sheet-input-view.ts` | Same shape, plus `{kind: "setup-error", fileName, message}` (a WASM-startup failure) and `groupCount` instead of `sectionCount` |
| `src/editor/save-export.ts` | `{kind: "idle"} \| {kind: "problems", problems: ExportProblem[]} \| {kind: "saved", fileName}` — `problems`' own `message` text was already translated at the moment `findExportProblems` produced it, so re-formatting here re-joins those same strings rather than re-translating them |

Defined in: the three files above
