# 015 — The preview is the viewer's, copied; an edit reopens the view after 150 ms

**Status:** accepted (2026-12-23). Backlog item 015.

## Context
The editor drew nothing of the lifebar it edits. `lifebar-viewer-web` v0.14.0 draws real lifebars through the library's `openView` / `composeView` (lifebar v0.13.0, decisions 005 to 007).

## Decision
1. **Copied as they are**, from `lifebar-viewer-web` v0.14.0: `src/preview/*` (list-painter, pixel-effects, canvas-effects, draw-list, frame-loop, lifebar-preview, match-state, state-controls, stand-in, view-files, unsupported, with their tests), `src/elements/lifebar-elements.ts`, and `src/wasm/lifebar-bridge.ts` (plus the editor's `write` and `resolveSpritePixels`, which the viewer does not have), `src/input/{candidate-files,sprite-sheet-folder-input,lifebar-folder-input,lifebar-folder-input-view}.ts` (the editor's reads the whole document and keeps the file's bytes, and does not drop unrecognized sections: dropping one would delete it on save). The two copies are kept alike by hand: a fix in one is made in the other the same day, the first line of each file says where it comes from. A shared home is proposed in the item's report (a roadmap item), not created here.
2. **The view is reopened from the edited text**, not patched: `live-view.ts` writes the document over the file's own bytes (what a save would give) with `writeLifebarDefinition`, replaces the lifebar file in the files given to `openView`, and swaps the preview in once the new one has had two frames to draw. The old view stays on screen until then.
3. **Delay 150 ms** after the last edit (`PREVIEW_DELAY_MS`). Measured in Chromium on this machine (ms, 4 runs, first is cold): GMS write 16 to 23, open 95 to 146, create preview 28 to 51, first paint 14 to 19; SFZ3 open 60 to 87, create 56 to 64; VHD (24.5 MB read) write 12 to 14, open 148 to 203, create 256 to 299, paint 10 to 27. A refresh costs 0.15 s (GMS) to 0.5 s (VHD) of the main thread: it cannot fit a frame, so a burst (undo held down, a field changed several times) is coalesced; one edit is shown 0.3 to 0.65 s after it.
4. **A face sprite is not checked against the lifebar's sheet** (`findEntryProblem`): `p1.face.spr = 9000,0` names the character's portrait (library decision 007 leaves the faces out of its picture for the same reason). Before, every real lifebar saved with 10 to 32 false warnings.
5. **The sprite sheet comes from the folder**, as in the viewer; "Choose a sheet…" stays for a wizard lifebar.

## Rejected
- Patching the view in place (the library has no edit call; `openView` is the one entry).
- A frame-by-frame reopen (see the measures).
- Importing the viewer as a package: not published; a shared package is the roadmap proposal.
