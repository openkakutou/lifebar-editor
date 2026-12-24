---
status: done
---
# A TrueType font chosen by its file is written with its .def

## Description
"A file of yours…" writes `fontN = font/x.ttf`, which Ikemen GO does not read: a lifebar's font is a `.fnt` or a `.def` that names the TrueType file (`font.go:176-452`). The Fonts tab says so since v0.27.0 and leaves the maker to write the `.def`. The preview draws neither that font nor the game's own ones (`font/default-3x5-bold.def`), which the template uses.

## Acceptance Criteria
- [x] Choosing a .ttf or .otf writes the font's `.def` beside it, saved with the lifebar, and the text shows in Ikemen GO
- [x] The preview draws the template's texts, or says why it cannot

## Result (2026-12-24)
A .ttf/.otf is written with its `.def` (`font-def.ts`), listed as files to write, saved under `font/` through the folder picker or downloaded; seen in the real Ikemen GO (`Round 1`, `FIGHT!` in Noto Sans). The preview draws the template's texts with a stand-in for the game's own font (lifebar v0.24.0); a TrueType font through its `.def` is still printed in the built-in font, and the Fonts tab says so.
