---
status: done
---
# Do the same for player 2

## Description
A small lifebar took about 57 gestures because every part is added twice. Wanted: on an element, an action that copies it to player 2 with the position mirrored and the facing set.

## Acceptance Criteria
- [x] One action creates player 2's keys from player 1's, mirrored (position, facing)\n- [x] It is one undo step

## Notes
Found on 2026-12-24 by building a small lifebar with the editor alone and opening it in the real Ikemen GO.

## Result (2026-12-24)
Done: "Do the same for player 2" (`src/editor/player-two.ts`).
