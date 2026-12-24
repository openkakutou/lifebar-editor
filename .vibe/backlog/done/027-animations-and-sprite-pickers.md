---
status: done
---
# Animations and a picker on every .spr

## Description
[Begin Action N] animations cannot be added, and face.spr is a number field, not a picker.

## Acceptance Criteria
- [x] An animation can be added ("Make this action…" on an `anim` key; the frames are not edited afterwards)
- [x] Every `.spr` key of the lifebar's sheet uses the sprite picker. `face.spr` is left a pair of numbers on purpose: it names a sprite of the character's own sheet (9000,0 in every real lifebar, see `export-validation.ts`), not one of the lifebar's, so a picker over the lifebar's sheet would offer the wrong pictures.

## Notes
Found on 2026-12-24 by building a small lifebar with the editor alone and opening it in the real Ikemen GO.

## Result (2026-12-24)
v0.28.0, with lifebar v0.24.0, character v0.42.0 and fnt v0.5.0. Seen in the real Ikemen GO: Round 1 and FIGHT! in a TrueType font written by the editor, a half transparent picture, the combo's text whole, a frame of an action made in the editor. The flight of a call was not compared with a real frame.
