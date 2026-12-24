# 018 — Dragging `[Combo]` needs the library's list to say who asked for each op

## Context
Backlog item 020. `[Action]` can be outlined and dragged because the messages it shows are sprites the app knows (decision 017). The `[Combo]` of a team draws a counter and a text as **glyph** ops (op 2) and, in some lifebars, `bg` and `top` sprites. The list carries no field that says which element asked for an op, so the app cannot outline the combo or find it under a pointer, and it does not guess (a glyph in the left half of the view may be a name, the timer or the combo).

## What the list of `../lifebar` would have to give
A last key, in the manner of `layers` (`../lifebar` decision 009), cutting `ops` into runs by the element that asked for them:

```
"owners": [[kind, side, from, to], ...]
```

- `from`, `to`: the run, in the same indices as `layers` (`ops[from:to]`), in order and without a gap; runs of one owner that follow each other are merged.
- `kind`: the section the ops belong to, lower case, as the library names them without the team-mode prefix: `"combo"`, `"action"`, `"lifebar"`, `"powerbar"`, `"face"`, `"name"`, `"time"`, `"round"`, `"winicon"`... An op the library draws for no section (a built-in text) has `kind` `""`.
- `side`: `0` or `1` for what is written for a player's or a team's half (`p1.`/`p3.` and `team1.` are 0, `p2.`/`p4.` and `team2.` are 1), `-1` for an element both sides share (`[Time]`, `[Round]`).
- Set the same way `View.beginLayer` sets the layer: each component's loop marks its owner before it adds its ops, a text marks its own and gives back the one it interrupted.

What the app then does, with no guess: the drawn bounds of an element are the union of the boxes of the ops of its runs: for a sprite op `[0, group, image, x, y, w, h, ...]` the box is fields 3 to 6, for a glyph op `[2, font, bank, codepoint, x, y, w, h, ...]` fields 4 to 7, each cut to the clip in force (as `drawnBoundsOfSprites` does today). The `[Combo]` halves (`kind "combo"`, side 0 and 1) then get an outline and a drag like the `[Action]` ones, and every other element could be found by its owner instead of by the sprites it names, which is what makes elements that share sprites (the life and power bars of the visual fixture) ambiguous today.

Ops other than the first two (a text `[3, index, x, y]` has no width) would need their box too; the combo does not use them.

## Decision (answered)
The library gave `owners` in v0.16.0 and the app uses it (decision 020). Until then, nothing of this was guessed in the app: `[Combo]` keeps its fields and the arrow keys (`team1.pos`, `team2.pos`), and has no outline and no drag, until the library gives `owners`.
