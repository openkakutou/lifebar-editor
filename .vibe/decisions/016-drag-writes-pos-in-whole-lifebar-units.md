# 016 — A drag in the preview writes `pos`, in whole units of the lifebar's space

## Context
Backlog item 016: an element of the preview is dragged to a new place and the file says where it now is.

## Decision
- **What is written: the element's `pos`** (`pN.pos` for a player's half of a section, `pos` for a section the players do not share), two whole numbers, the first one written (the library keeps the first of a repeated key, `ini.go` `addKey`). Spaces and what follows the second number stay as written. Nothing else in the file changes.
- **Rejected: `offset`.** In the real files read (GMS, MFJ2, SFZ3, Ikemen GO's own `data/fight.def`, copies in the scratch folder) `pN.pos` is where a whole bar sits and `*.offset` is a sub-part inside it (`p1.mid.offset = 66,10` in MFJ2, `p1.mid.offset = 0,-1` in Ikemen GO's). Writing an offset would move one sprite of the element, not the element. The library places a sprite at `(pos + screen offset + shift + offset) * scale` (`layout.go` `placeAxis`): both add the same way, so `pos` moves everything the element draws.
- **Rejected: adding a `pos` line** to an element that writes none: that changes a line the person did not ask for. Such an element (and one whose `pos` is not two whole numbers, or a selector such as `p*.pos`) is not draggable; the fields panel says so.
- **Both sides.** `pos` is an absolute coordinate of the lifebar's space for player 2 as for player 1 (GMS `p1.pos = 142,12`, `p2.pos = 177,12`; MFJ2 `p2.pos = 320,20`); a mirrored element (`facing = -1`) is drawn mirrored around its anchor, but the anchor is not mirrored. A move to the right on screen therefore adds to x for both players. Checked in Chromium on the four files, player 1 and player 2, with the drawn bounds moving the way the pointer does.
- **`[Combo]` with one shared `pos` is not draggable.** MUGEN's shared `pos` of `[Combo]` is mirrored for team 2 (`parse.go`: `Localcoord[0] - pos.x`), so the sign of a move depends on the team grabbed, which the draw list does not say.
- **Units.** The library's scale is `320 / localcoord width` for both axes at the preview's 320 x 240 view, so a pointer movement of `p` pixels on a canvas `W` pixels wide is `p / W * localcoord width` units, rounded half away from zero, measured from where the pointer went down (no drift), whatever the preview's size.
- **Which element is dragged**: the one under the pointer, the selected one first when its box holds the point (the sprites two elements share make the picture ambiguous).
- **History.** While dragging the document shows each position without an undo step; the release makes one step. Escape or a cancelled pointer puts the value back and records nothing; an arrow press is one step.
- **Live.** The preview is opened again one lifebar at a time while moves come (`LiveView.follow`), not after the 150 ms quiet an edit waits for, which a continuous drag would never give.
- **Keys.** Arrows move by 1, Shift by 10, only when the preview itself has focus, so the list and the text fields keep theirs. They are fixed keys, named under the shortcuts panel, not rebindable actions.
- **Touch.** Pointer events, and the canvas has `touch-action: none`.
- **Later (decision 017):** `[Action]` and `[Combo]` written for each team (`team1.pos`, `team2.pos`) are found like a player's half, and `[Action]` is draggable by its messages.
