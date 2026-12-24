# 022 — The lifebar's fonts are listed with samples, chosen and replaced from the editor

## Context
Backlog item 023. A key says `font = 3,0,1` and nothing in the editor said what font 3 is.

## Decisions
- **The glyph bytes are not read by the editor.** The library's view already holds every font's glyphs (`viewGlyph`), but not their layout and not a list. Added to `../lifebar` (v0.17.0 line, unreleased at the time of writing): `viewFonts(view)` (number, size, spacing, offset, banks, glyphs, of each font the view draws) and `viewSample(view, font, bank, text)` (where each glyph of a text goes, as the lifebar prints it). The editor paints a sample from those two calls and `viewGlyph`; it has no font parser and no `fontRead`/`fontWrite` (fnt's `ReadDocumentV1/V2` exports stay unused until glyphs are edited, which is not for now).
- **A font a view does not draw** is a TrueType font (Ikemen GO draws it, the preview prints its texts in its built-in font, library decision 006), a file the library could not load (its own message is shown: "not found"), or a font with no glyphs. A font is "used" by a key `…font = N,…` (`readFontCatalog`); one no key uses says so.
- **Sample texts**: "0123456789 ROUND FIGHT!", then the text of each element that uses the font (`team1.text.font` with `team1.text.text`, `%i`, `%d`, `%p` filled with sample counts), then "0123456789" in each bank (at most 8).
- **One list, two uses**: the "Fonts" tab (replace, add) and the dialog opened by the font field's "See the fonts…" (pick: a "Use" button per font). A pick writes only the font number, the bank, alignment and colour kept.
- **Replace and add**: `fontN = <path>` is an entry edit or an added entry (`fontInsertion`: the next number, after the last `fontN` line of `[Files]`), both undo steps. A file of the folder is offered as its path from the lifebar's folder; a file the user adds is put in the preview's files as `font/<name>` and written as that path, but a browser cannot write into the user's folder: the panel says to copy it beside the lifebar. A `.sff` the user adds (a bitmap font's sprites) is only given to the preview.

## Not done
- No sample drawn for a TrueType font (the library has no glyphs for it).
- The picker dialog has no visual baseline: the visual fixture's only font is used by a `[Time]` key with no font field in the fields panel.
