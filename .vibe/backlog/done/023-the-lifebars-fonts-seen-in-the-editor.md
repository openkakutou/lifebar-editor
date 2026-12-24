---
status: done
---
# The lifebar's fonts, seen in the editor

## Description
A key says `font = 3,0,1` and a creator cannot tell what font 3 is without opening `[Files]` and then the font file. List the lifebar's fonts (`[Files]` `fontN`), each with a sample text drawn in it (what the preview draws for it), chosen from a field, and replaced by another font file of the folder. Editing glyphs is not for now.

## Notes
- The library draws text with these fonts already (`view`); the sample can come from a draw request for a text in font N. The fnt library (v0.4.1) has `ReadDocumentV1`/`ReadDocumentV2` for the bytes of a font; its decision 003 says the exports (`fontRead`, `fontWrite`, stateless JSON) belong in `../lifebar`'s WASM. Add them only when this item uses them (replacing a font means writing a `fontN =` line, which needs only `Write`; reading bytes is for showing glyphs).
- Replacing a font file: a file of the folder chosen in the editor, written as `fontN = font/<name>`; the editor already holds the folder's files.

## Acceptance Criteria
- [x] The fonts of `[Files]` are listed with their number, file and a sample text drawn in each
- [x] A font field shows which of them it names, with the sample
- [x] A font can be replaced by another file of the folder, as one undo step

## Result (2026-12-24)
v0.23.0, with lifebar v0.18.0: a Fonts tab with a sample of each font drawn with its own glyphs, the same list from a font field, a font replaced or added as one undo step. The combo of the VHD lifebar was compared with the real Ikemen GO (a copy with a shorter intro): same drawing. Left out: no sample for a TrueType font; the picker dialog has no reference picture; the Fonts tab is checked on a picture at 1280 px only.
