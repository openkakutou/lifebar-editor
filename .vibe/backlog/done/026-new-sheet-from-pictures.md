---
status: done
---
# A new sprite sheet from PNG files

## Description
A lifebar maker with three PNG files cannot make a sprite sheet in the editor: it needs a script and an existing sheet. Wanted: "New sheet from pictures…" (several PNG at once, group and number proposed and editable, the axis chosen on the picture, transparency from the PNG) and "Add pictures…" to an existing sheet, saved beside the .def (showDirectoryPicker where the browser allows). Needs ../character's saveSff to start from an empty sheet and not panic when the only sprite is deleted.

## Acceptance Criteria
- [x] A sheet is made from several PNG files with group, number and axis set in the editor
- [x] Pictures are added to an existing sheet
- [x] The sheet is saved beside the .def

## Notes
Found on 2026-12-24 by building a small lifebar with the editor alone and opening it in the real Ikemen GO.

## Result (2026-12-24)
v0.27.0, with lifebar v0.23.0 and character v0.40.0. A sheet made in the editor from three PNG files draws its bars and faces in the real Ikemen GO, and the template shows Round 1, FIGHT!, the names, the timer and a combo there. The folder picker was not clicked for real (headless Chromium refuses it); a half transparent PNG was not tried.
