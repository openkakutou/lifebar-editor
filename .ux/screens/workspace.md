---
slug: workspace
title: Workspace
status: implemented
source: [src/shell/workspace-shell.ts, src/shell/elements-list.ts, src/editor/fields-panel.ts, src/editor/field-controls.ts, src/editor/key-schema.ts, src/shell/live-view.ts, src/style.css]
---

# Workspace

## Purpose
Change a lifebar and see the change: pick an element, see where the preview draws it, edit its fields, save without breaking the file.

## Layout
`wuik-app-shell` at `100dvh`, no page scroll; each pane scrolls inside itself. Toolbar (one wrapping row): name and version, file name (ellipsis, full name as `title`) and the unsaved tag, Undo, Redo, "Open another lifebar…", Save (primary), the theme switch ("Light theme" / "Dark theme", the system's at first, then remembered), Shortcuts, language. On a window as narrow as a phone (40 rem) the toolbar is two rows: the file name (a dot while unsaved), theme, shortcuts and language; then undo and redo as glyphs, open and save; long names stay as accessible names. A notice bar under it holds Save's warnings and "Export anyway", hidden when empty. Three panes, their titles plain one-line headings (the preview's sentence is a help hint beside its title; no card), the columns 15 and 21 rem (13 and 19 under 1200 px): Elements (filter by name, list, sprite sheet row), Preview (stage, notes), a right column of three tabs, Fields (where the selected element is drawn, then the entries in groups by part of the element: the first group open, the others folded, each field named in words with its key under the name, what it does and its default, a control for its kind: two boxes for a position, a pair of boxes drawn by the kit (`wuik-field-pair`: one name, two short number boxes) for two numbers, a switch, a choice, the lifebar's fonts (a choice and "See the fonts…", a dialog of the same samples with a "Use" button each) with bank, alignment and colour, a sprite with its picture, an animation with whether its action is in the file; "Add…" at the end of a group offers the keys the library reads there that the file lacks, written after their neighbours; "×" removes a line; both are undo steps; a key the library does not read is under "Other keys" by its own name) and Fonts (each font of `[Files]`: number, file, state (drawn, not found with the library's message, TrueType, no glyphs), measures and banks, the keys that use it or "No element uses this font.", a sample drawn with its own glyphs: the standard text, the text of the elements that use it, every bank; "Replace with…" a font file of the folder, "A file of yours…", and at the end "Add a font of the folder…" or a file of yours as the next fontN, each an undo step) and States to try (so a state is changed with the preview at its size). Under 900px: the page scrolls; the Preview first (its title and hint hidden, the stage names its keys in its `aria-label`), then the states strip, then a `wuik-select` choosing Elements or Fields.

### The elements list
One tab stop: Up, Down, Home, End and typing the start of a name move the focus; Enter, Space or a click select. The sections of the single match come first; `Simul`, `Turns` and `Tag` sections are grouped apart (a heading with their count, folded), then the `[Begin Action]` blocks. The filter (a part of the name, any case) shows only the matching elements, in the groups it opens, and says how many match.

## Interactions
| Element | Action | Result |
|---|---|---|
| Element row | Click, Enter, Space; the arrows move the focus | The element is outlined in the preview, its fields shown |
| Preview | Click | Selects the smallest element drawn under the point (found by the sprites each names); nothing happens on an empty spot |
| Preview | Drag (mouse, pen, finger) | Moves the element under the point (the selected one where its box holds it): its `pos` follows in whole units of the lifebar's space, live in the preview and the fields; release is one undo step, Escape cancels |
| Preview focused | Arrows, Shift+arrows | Move the selected element by 1 unit, by 10; one undo step per press; the list and text fields keep their own arrows |
| Field | Change, then Tab or Enter | Value committed trimmed, one undo step, preview redrawn 150 ms later; focus stays |
| Sprite field | Choose | Written as `group, image`; "none" writes an empty value |
| States to try (second tab of the right column) | Slider, select, button | Preview follows at once, at its size; never touches the file. Life, power, combo, messages and calls are open, the rest folded under the kit's headings |
| Messages (in the states) | Choose a message, "Send for Player 1" / "Player 2" | The `[Action]` message slides in from that side, holds and slides out as in a match; "Keep messages on screen" holds them to place the section; a lifebar without `[Action]` says so and offers none |
| `[Action]` team half | Drag, arrows | Moves `teamN.pos`; it is found by what the library says it draws (the messages shown, the owners of the list). `[Combo]` halves are outlined by what the library says they draw and dragged the same way |
| Undo, Redo, Ctrl+Z, Ctrl+Y | | Fields and preview follow; Ctrl+Z inside a text field is the field's own |
| Save, Ctrl+S | | A blocking problem (a `;` in a value) is listed and nothing is saved; a warning lists and offers "Export anyway" |
| "Open another lifebar…" | Click | Asks first when unsaved; then a dialog with the folder input and the wizard |

## States
An element with no `pos` of its own as two whole numbers (and the MUGEN form of `[Combo]`, whose one `pos` serves both teams) cannot be dragged: the fields panel says so under where it is drawn.

Preview: "Opening the lifebar…", the library's error in words, or why nothing is drawn. Fields with no sheet: a disabled field with a hint. A refused edit (a line break in a value): the preview keeps the last good picture and says why.

## Accessibility
Toolbar `role="banner"`; rows are real buttons; fields are labelled by their key; errors are the kit's `aria-describedby` messages; the dialogs trap focus.

## Calls
The states to try play each call from its start: Round, Single round (round 1 with one win needed on both sides, the call the library draws over the default one), Fight, K.O., Double K.O., Time over, Win, Draw. The final round's call waits for the library to be told the game's limit of draw games (`../lifebar/.vibe/backlog/018`). The layers of a call (`round.default.bg0` to `bg31` and `top`, and those of `round.single`, `round.final`, `fight`, `ko`, `dko`, `to`, `draw`, `win`) are groups of the Round element's fields, named "Fight call, background 1", "Round call: default, over it"; the call is outlined while it plays, found by a click and dragged by its `pos` like any element.

## The screenpack's size
A lifebar that says no `[Info] localcoord` is drawn at the size of the screenpack it runs under, which its file does not say. The preview's title row then holds a select, "Size of the screenpack this lifebar is made for" (320 x 240, 640 x 480, 1280 x 720, 1920 x 1080), and a line under the picture says where the size comes from: "as data/system.def says" (a `system.def` of the lifebar's folder or a parent), "the size you chose" (remembered), or "assumed to be 320 x 240, choose the one it is made for". A lifebar that names its own size shows neither.

## The mode sections
Under "Rounds won", the states choose the game mode the lifebar's mode sections show in (none, versus, arcade, training, survival, time attack, watch) and the values they show: the time so far, the match number, each side's score, AI level and wins in a row. `[WinCount]` shows in versus, `[Timer]` in time attack, `[Score]` in arcade and training, `[Match]` in survival, `[AILevel]` in watch. The seconds left and each side's combo damage are sliders whose name the kit draws over them.

## Making a lifebar from nothing
- "Add an element…" under the elements list: the sections Ikemen GO reads that the lifebar lacks (Info, Files, Lifebar, Powerbar, Face, Name, Time, Combo, Round, WinIcon), each with the few keys that start it; one undo step. A new lifebar from the template already holds every section the game needs to start a match (Ikemen GO crashes without the Simul and Turns life bars and the WinIcon), with texts for the Round, FIGHT!, KO and win calls, the names, the timer and the combos in the game's own font 1 (`font/default-3x5-bold.def`): a sprite alone is a held frame and its call lasts one tick, so each call names its `displaytime`.
- "Add a part…" at the end of the fields of an element: the parts it lacks (background, trailing bar, front, a font, the calls) by the key that creates each one; a part of player 2 or team 2 starts facing inwards (`facing = -1`).
- "Do the same for player 2" at the end of the fields, shown while a `p1.` key lacks its `p2.` twin: position mirrored across the lifebar's width, horizontal range and offset negated, drawings facing the other way, texts aligned the other way; one undo step.
- Sprite sheet row: "New sheet from pictures…" (no sheet) or "Add pictures…" (a sheet): a dialog where PNG files are chosen (several at once); each row shows the picture, a group and an image number (the first groups the sheet does not use, editable; a key already taken is told and the button is off), an axis (a click on the picture, or two numbers) and keeps the PNG's transparency. "Make the sheet" / "Add to the sheet" writes it through the character library (`saveSff`) and the preview draws it at once. "Save the sheet beside the lifebar…" then writes the file in the folder the person picks (`showDirectoryPicker`) or downloads it where the browser has no picker.
- A TrueType file chosen with "A file of yours…" is written as Ikemen GO reads it: a font `.def` (`Type = truetype`, `Size = 0,16`, `File = the file`) beside it, `fontN` naming the `.def`. The Fonts tab lists the two files to write and "Save the font files beside the lifebar…" puts them under `font/` in the folder the person picks (or downloads them). A bare `.ttf` already in `[Files]` is flagged: the game does not read it. A font through its `.def` is "A TrueType font through its .def": the game draws it, the preview prints its texts in its built-in font.
- The game's own fonts (`font/default-3x5.def`, `default-3x5-bold.def`) are drawn in the preview by a font of the library's own of the same cell and the Fonts tab says so ("The preview draws a font of ours of the same size in its place"); `debug.def` is TrueType and not drawn.
- "Make this action…" under an `anim` key whose action the file lacks: a dialog of frames (a sprite of the sheet and ticks each), "Add a frame", "Remove", "Make action N"; one undo step; with no sheet it says to load one.
- The pictures dialog: the kit's file button ("Choose PNG files…"), each picture shown at a whole zoom (to 8 times, in 320 x 96) so a 12-pixel bar can be clicked, the axis pixel outlined with a line across through it, "Group and image" and "Axis" as the kit's pairs; the list scrolls and "Make the sheet" stays in view on a phone.
