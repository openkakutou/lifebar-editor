---
status: todo
---
# Animations and a picker on every .spr

## Description
[Begin Action N] animations cannot be added, and face.spr is a number field, not a picker.

## Acceptance Criteria
- [ ] An animation can be added and edited (not done)\n- [x] Every `.spr` key of the lifebar's sheet uses the sprite picker. `face.spr` is left a pair of numbers on purpose: it names a sprite of the character's own sheet (9000,0 in every real lifebar, see `export-validation.ts`), not one of the lifebar's, so a picker over the lifebar's sheet would offer the wrong pictures.

## Notes
Found on 2026-12-24 by building a small lifebar with the editor alone and opening it in the real Ikemen GO.

## Result (2026-12-24)
The picker part is settled as above; the animations are still to do, so the item stays `todo`.
