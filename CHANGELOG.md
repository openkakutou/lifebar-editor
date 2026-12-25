# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.29.0] - 2026-12-25

### Added

- The preview draws the frames of a lifebar's actions scaled, turned and faded as the library composes them, moving from one frame to the next (`Interpolate Scale`, `Interpolate Angle`, `Interpolate Blend`). The outline of an element, and the click that finds it, hold the turned sprite. Needs lifebar v0.25.0.

## [0.28.0] - 2026-12-24

### Added

- "Make this action…" on an `anim` key whose action the file lacks: a dialog of frames (a sprite of the sheet and its ticks each, "Add a frame", "Remove") that adds the `[Begin Action N]` as one undo step; the frames are written by the library as lines of their own (needs lifebar v0.24.0).
- A TrueType file chosen by "A file of yours…" is written with its font `.def` (written by the fnt library, `npm run wasm:download:fnt -- v0.5.0`: `Type = truetype`, `Size = 0,16`, the file beside it), which is what Ikemen GO reads; the Fonts tab lists both files to write and "Save the font files beside the lifebar…" puts them under `font/` in the folder picked (or downloads them). The state says "A TrueType font through its .def". Seen in the real Ikemen GO.
- The Fonts tab says a font Ikemen GO has itself (`default-3x5.def`, `default-3x5-bold.def`) is drawn here by a font of the library's own of the same cell (needs lifebar v0.24.0): the preview now draws the template's names, timer and combos.

### Fixed

- The pictures dialog uses the kit's file button and field pairs (group and image, axis) instead of the browser's bare file input and boxes; a small picture is shown at a whole zoom (a 12-pixel bar at 3 times) with the axis pixel outlined and a line across through it; the list scrolls so "Make the sheet" stays in view on a phone; French and 390 px looked at; a half-transparent PNG makes a true-colour sheet that Ikemen GO draws through.
- The template's combo counters sit 10 units in from the edges (`team1.pos = 10, 70`, `team2.pos = 310, 70`): at 0 and 320 the first letter of "3hits" was cut by the screen's edge in the real program.

## [0.27.0] - 2026-12-24

### Added

- "New sheet from pictures…" and "Add pictures…" (sprite sheet row): several PNG files at once, each with a group and an image number (proposed from the groups the sheet does not use, editable, a key already taken is told), an axis chosen by a click on the picture and the PNG's transparency; written by the character library (`saveSff`, v0.40.0, `npm run wasm:download:character -- v0.40.0`), drawn by the preview at once, and "Save the sheet beside the lifebar…" writes it in the folder the person picks (a download where the browser has no picker).
- "Do the same for player 2" at the end of an element's fields: the keys of player 2 that player 1 has and it lacks, the position mirrored across the lifebar's width, the range and offset negated, drawings and texts turned the other way; one undo step.
- The Fonts tab says what Ikemen GO does with a bare TrueType file in `[Files]` (it does not read it: a font `.def` is needed) and tells the game's own fonts (`font/default-3x5.def`, `default-3x5-bold.def`, `debug.def`) from a font missing beside the lifebar.

### Fixed

- A new lifebar from the template shows what a maker expects in the real Ikemen GO: the names, the timer, the combo counters and the Round, FIGHT!, KO and win calls (texts in the game's own font 1, each call with a `displaytime`: a sprite alone is a held frame that ends at its first tick, and a bare `.ttf` in `[Files]` is not read by the game, so names and timer were invisible). Seen in the real program: Round 1 at tick 120, FIGHT! at 170, "3hits" at 470, names and timer throughout.

## [0.26.0] - 2026-12-24

### Added

- The preview paints a colour over the screen (the fade in and out of a round) when the lifebar library asks for it.

- "Add an element…" under the list: the sections Ikemen GO reads that the lifebar lacks ([Info], [Files], [Lifebar], [Powerbar], [Face], [Name], [Time], [Combo], [Round], [WinIcon]), each with the few keys that start it, one undo step.
- "Add a part…" at the end of an element's fields: the parts the element lacks (background, trailing bar, front, top, a font, the calls of the round) by the key that creates each one; a part of the second player's or the second team's starts facing inwards.

### Fixed

- Ctrl+Z and Ctrl+Y typed in a field of the kit undo the text of the field, not the document: the shortcut looked at the field's host, not at where the key was typed.
- A sheet chosen with "Choose a sheet…" is given to the preview too, under the name the lifebar's `[Files]` says: a lifebar made from the template drew nothing until it was saved and opened again.
- The starter template writes the sections Ikemen GO reads (`[Info]`, `[Files]`, `[Lifebar]`, `[Powerbar]`), where it wrote `[Life Bar 0]` and `[Power Bar 0]`, which the game does not read, and no empty sprite reference that stopped the first save.

## [0.25.0] - 2026-12-24

### Added

- The size of the screenpack the lifebar is made for. A lifebar that says no `[Info] localcoord` is drawn at the screenpack's size, which its file does not say: it is read from the `system.def` of the folder (the lifebar's own folder, then its parents), else assumed 320 × 240, and a select by the preview's title chooses it (remembered); a line under the picture says which. It needs the library's `openViewWith` (lifebar 0.20.0).
- "Final round" in the states to try: round 2, one win each, the limit of draw games reached; the library then draws the final round's call (`round.final`).
- The game mode, and what its lifebar shows: the wins in a row (versus), the time so far (time attack), the score (arcade, training), the match number (survival) and the computer's level (watch).
- The layers of a call are fields: `round.default.bg0` to `bg31` and `top` (also `round.single`, `round.final`, `roundN`, `fight`, `ko`, `dko`, `to`, `draw` and the win call), each its own group named "Round call: default, background 3", "Fight call, over it", with the sprite, animation, offset, scale... of an element. The library is lifebar v0.21.0, which draws them.
- "Single round" in the states to try: the round call of a first round that one win decides (it sets round 1 and one win needed, and "Round" sets two again).

### Changed

- web-ui-kit 0.29: a two-number field (a position, a scale, a range) is the kit's `wuik-field-pair` with one name for both boxes, and the language switcher is named by the kit. The "Seconds left" and "Damage" sliders show their label. The search icon is a magnifier (0.29.1).

## [0.24.0] - 2026-12-24

### Changed

- "Elements" and "Preview" are plain one-line headings, not cards (the preview's sentence is a help hint beside its title), and the side columns are narrower: the preview is 816 px wide at 1440 (752 before), 656 at 1280 (592) and 464 at 1024 (432).
- web-ui-kit 0.28: the sprite picker gives the search box the focus with `focus()`, the element rows cut a long name with the kit's `truncate` (the player's name stays at the end), and the empty sprite sheet uses the kit's empty state.
- The fields' title is a plain heading with the selected element's name (none while no element is selected), not a card saying "Fields" beside a tab that says it too.
- The picture of the preview sits right under its title instead of being centred in the room left, and at 1024 px the file name stays on the toolbar's row when it fits (English); in French it still takes a second row, as before but no longer a third.
- The sample of a TrueType font in the Fonts tab is the browser's drawing from the font's file, said plainly not to be the game's own drawing.

### Added

- The visual fixture's TrueType font is a subset of Noto Sans Regular (SIL Open Font License, `OFL.txt` beside it) and no longer Ubuntu Title, whose own name table says LGPL, not the licence the fixture stated.
- Accessibility-tree snapshots (`tests/visual/aria-tree.spec.ts`) of the launch screen, the toolbar, the elements, the preview, the fields, the states, the fonts, and the two picker dialogs; baselines for the font picker and the Fonts tab at 390 px, in English and French.

## [0.23.0] - 2026-12-24

### Added

- A "Fonts" tab lists the fonts of the lifebar's `[Files]`: number, file, whether the library draws it, not found (with its message), TrueType (printed in a built-in font here), its measures and banks, the keys that use it or that none does, and a sample drawn with its own glyphs (the standard text, the text of the elements that use it, every bank).
- A font field has "See the fonts…": the same list in a dialog, to choose a font by its sample.
- A font is replaced by another font file of the folder or one of the user's, and a new font is added as the next `fontN`, each as one undo step. A file of the user's is added to the preview only: it must be copied beside the lifebar before the saved file is used.

### Changed

- An added key is written after its neighbours (the same part of the same player), not at the end of its section: the lifebar library's new `after` on an entry to add (its decision for item 017). The library is now v0.18.0, which also draws the font samples.

## [0.22.0] - 2026-12-24

### Added

- The fields of an element are grouped by part (position, background, trailing bar, front, text, shakes, timing...), folded but the first, each named in words in English and French with its key under the name and a sentence of what it does and its Ikemen GO default. They are read from the keys the lifebar library reads, in every section, not the combo only; a key it does not know stays editable under its own name in "Other keys".
- A control for each kind of value: two boxes for a position or a scale, four for a window, a colour picker and the lifebar's own fonts (with bank, alignment and opacity) for a font, a switch, a choice, the sprite picker, and for an animation number whether its action is in the file. Writing one number back keeps the author's spaces, commas and comment (`0.5,0.5` becomes `0.5,0.6`).
- "Add..." on a group offers the keys the library reads there that the file lacks, with where each starts; a line can be removed with its button. Each is one undo step, and the file changes by that line only .

### Changed

- web-ui-kit 0.27: the side tab is chosen with the kit's `select`, the list's tab stop follows the selected row (the two shortcuts are gone) and the empty cases use the kit's empty state.
- The visual tests tolerate 0.02 % of changed pixels (they tolerated more) and the version label has one width in screenshots, so a release moves nothing beside it.
- `docs`: the fields panel, its schema and the VHD font (decision 021: its fonts are found).

## [0.21.0] - 2026-12-24

### Added

- The combo of each side is outlined in the preview, found by a click and dragged (its `team1.pos`, `team2.pos`), like every other element: the lifebar library v0.16.0 says which operations belong to which element (`owners`), which now also find the elements that name no sprite or share one.
- The states to try: "Hit" keeps the fighter in its hit reaction for a time (the trailing life waits as in a match), a "Damage" slider and a "New hit" button for each side's combo (the combo text shows its damage and share of the life, and shakes on a new hit).
- The fields of `[Combo]` are typed as the library reads them (counter and text with their variants by hit count, shakes, decimal format): a flag is a switch, a facing a choice, a number list says what is wrong with it, a text explains `%i`, `%d`, `%p` and `\n`.
- A sprite field shows its sprite and opens a picker: every sprite of the open sheet with its picture, a search by group and image, the keys of the kit's list.

### Changed

- The lifebar library v0.16.0 (layers from -1, owners, the fighter's hit state, the combo's text).

## [0.20.0] - 2026-12-24

### Changed

- The states to try are the second tab of the right column, beside the fields: the preview keeps its size while a state is changed (752 px wide at 1440 x 900, with the states open). The most used (life, power, combo, messages, calls) are open, the rest folded; under 900 px the preview sticks to the top of the page while the states and the fields scroll under it.
- web-ui-kit 0.26 (types shipped, Tab repaired in dialogs; 0.25 brought the rest): the list's keys (arrows, Home, End, type to find), the group headings, the search field of the filter, the theme (controller and switch) and the icon buttons come from the kit; the app's copies and its hand-written `src/types/web-ui-kit.d.ts` are removed. The list keeps the focus on a heading too.
- The warning about a sprite the sheet does not hold is confirmed in the real program: Ikemen GO logs `missing sprite 11,4` once and carries on.

## [0.19.0] - 2026-12-24

### Added

- The messages of `[Action]` ("First attack", "Counter hit", "Danger" and the others the stock `action.zss` sends) among the states to try: sent for a side at a click, they slide in and out as in a match; a lifebar without `[Action]` says so. An option keeps them on screen to place the section.
- `[Action]` and `[Combo]` are listed by team ("Team 1", "Team 2") with their own fields; an `[Action]` half can be dragged (or nudged) by its messages: its `team1.pos` and `team2.pos` change, nothing else in the file.

### Changed

- The lifebar library v0.15.0. The painter ignores the new `layers` key of its list: every lifebar draws as before.
- The preview's clock goes on across the pictures an edit makes, so a message or a call sent before an edit is not lost by it.
- On a phone the toolbar is two rows: short names (or a glyph for undo and redo), the full names kept for assistive technology.
- The warning about a sprite the sheet does not hold says what Ikemen GO does: it draws nothing for it, logs a warning and carries on.

## [0.18.0] - 2026-12-24

### Added

- A theme switch in the toolbar and on the launch screen: the system's theme at first, then the choice, which is remembered.
- A filter by name in the list of elements.

### Changed

- The preview is the largest thing at 1440 x 900: the states to try are a strip under it, folded until its heading is opened (one tap away on a phone, where the preview's title and hint no longer take the top of the screen).
- The list of elements puts the single match first; the Simul, Turns and Tag sections are grouped apart, then the `[Begin Action]` blocks, each group folded. The list is one tab stop: the arrow keys, Home, End and typing a name move the focus, Enter selects.

## [0.17.0] - 2026-12-23

### Added

- An element of the preview can be dragged (mouse, pen or finger): its `pos` changes in whole units of the lifebar's space, shown live in the preview and in the fields, as one undo step; Escape cancels. With the preview focused, the arrow keys move the selected element by 1 and Shift by 10. Both players' sides move the way the pointer does, and no other line of the file changes. The keys are named under the shortcuts panel.

## [0.16.0] - 2026-12-23

### Added

- The editor shows the lifebar as a match draws it (the viewer's preview, library v0.13.0), with the states to try, the selected element outlined where it is drawn, and a click in the preview selecting it. An edit shows in it 150 ms after the last one.
- A launch screen (open a folder, or start a new lifebar), a toolbar that always says whether there are unsaved changes, and a list of elements beside the fields of the selected one, with what is wrong with a value written next to its field.
- The sprite sheet is found in the lifebar's folder; a folder with several `.def` files opens its `fight.def`.
- "Open another lifebar…" and closing the tab ask before dropping unsaved changes.

### Changed

- Save is the one primary action; the sprite sheet picker and the accordion of elements are replaced by the new panes (the sprite thumbnails stay under "Browse sprites…"). `@openkakutou/web-ui-kit` ^0.24.0, lifebar library v0.13.0.
- The visual tests run in the pinned Playwright container in CI.

### Fixed

- A face sprite (`p1.face.spr = 9000,0`) is no longer reported as missing from the sheet: saving a lifebar nobody changed no longer asks "Export anyway".
- The semi-transparent edges of a lifebar's PNG sprites are no longer darkened: sprites are decoded as Ikemen GO does. Lifebars also load with one module less to download.

## [0.15.0] - 2026-12-16

### Added

- Lifebars are now opened and saved by the shared OpenKakutou lifebar library, following Ikemen GO's reading rules. Real lifebar packs that failed to open before (most community packs, because of their animation and credits lines) now open. Saving keeps everything you did not edit — comments, spacing, order, unknown settings, line endings — so saving without changes gives back the exact same file. A setting typed with a leading or trailing space is saved without it, as Ikemen GO reads it.

### Changed

- Moved to the redesigned shared look (web-ui-kit 0.17, "Studio": dark by default, new colour tokens, 14 px text and 34 px controls).

## [0.14.0] - 2026-10-07

### Added

- The lifebar editor is now also available as a standalone desktop app for Windows, Mac and Linux, which opens and saves lifebar `.def` files on your computer; the web version is unchanged.

## [0.13.0] - 2026-09-18

### Added

- A visual-regression test suite now catches accidental changes to how the sprite sheet browser's decoded thumbnails and the elements editor's sprite-assignment picker actually render, checked automatically via `npm run test:visual`, in its own CI check separate from the regular test suite.

## [0.12.0] - 2026-09-14

### Added

- Loading a lifebar now works by selecting or dropping an entire folder instead of a single file, so a distributed lifebar pack's `.def`-style file is found automatically alongside its other assets. If the folder contains more than one candidate file, you're asked which one to load; a folder with none shows a clear error. This replaces the previous single-file picker/drop zone.

## [0.11.0] - 2026-09-10

### Added

- The version number shown in the app now always matches the published release, so it can no longer silently drift out of sync and show a stale number.

## [0.10.0] - 2026-09-09

### Added

- The app now supports English and French. A language switcher in the toolbar changes the displayed language instantly, with no page reload, and the choice is remembered the next time the app is opened.

## [0.9.1] - 2026-09-08

### Fixed

- Fixed a collapsed sprite group in the sprite browser still showing its thumbnails instead of hiding them.

## [0.9.0] - 2026-09-06

### Added

- Save/Export, Undo, and Redo now each have a keyboard shortcut (Ctrl+S, Ctrl+Z, Ctrl+Y by default), shown as a tooltip on their own button. A new "Keyboard Shortcuts" panel lets users rebind any of them to a key of their choosing, with the change remembered the next time they open the app. Undo/Redo defer to a text field's own native undo while typing in it; Save/Export always works and never lets the browser's own "Save Page" dialog appear instead.

## [0.8.0] - 2026-09-03

### Added

- Every edit made in the elements editor can now be undone and redone, with dedicated Undo/Redo buttons in the toolbar that show whether either is currently available. Starting or loading a different lifebar clears the undo history, so it never tries to reapply an edit against the wrong document.

## [0.7.0] - 2026-08-31

### Added

- Users can now start a brand-new lifebar without loading a file first: either blank, or from a bundled starter template with a life bar and power bar already set up. Starting a new lifebar while the current one has unsaved edits asks for confirmation first, naming what would be lost.

## [0.6.0] - 2026-08-27

### Added

- Users can now save/export their edited lifebar as a downloadable `.def`-style file, preserving every element and sprite assignment. If a sprite reference still needs attention (unresolved, or no sprite sheet loaded) the export shows a clear warning naming the affected element, with an explicit "Export anyway" option instead of losing in-progress work; a value that can't safely be stored in this file format (containing a `;`) blocks the export outright until fixed, so a file is never silently exported broken.

## [0.5.0] - 2026-08-20

### Added

- Users can now select any element of a loaded lifebar (life bar, power bar, combo counter, round display, and so on) and edit its properties directly, and assign a sprite to any property that references one by picking from the loaded sprite sheet. An element needing a sprite sheet that isn't loaded yet, or referencing a sprite the loaded sheet doesn't actually have, is flagged clearly — even while collapsed — instead of failing silently or corrupting the file.

## [0.4.0] - 2026-08-19

### Added

- Users can now load a `.sff` sprite sheet and browse its sprites as thumbnails, grouped the same way the file organizes them, in preparation for assigning sprites to lifebar elements. A missing sprite sheet WASM build shows a clear setup message instead of a silent failure, and a corrupt or unreadable file shows a clear error naming the problem.

## [0.3.0] - 2026-08-18

### Added

- Users can now load a lifebar file to edit by selecting it or dragging it onto the app — MUGEN and Ikemen GO-specific files alike, with unrecognized Ikemen extensions preserved rather than dropped. A malformed file shows a clear error naming the exact line that failed to parse instead of crashing.

## [0.2.0] - 2026-08-17

### Added

- Adopted the shared `web-ui-kit` design system as this app's root frame: a themed layout shell with the app title and version, styled entirely with design tokens instead of ad-hoc CSS. If the design system fails to load, a clear error message is shown instead of a broken or blank page.

[Unreleased]: https://github.com/openkakutou/lifebar-editor/compare/v0.29.0...HEAD
[0.29.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.28.0...v0.29.0
[0.28.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.27.0...v0.28.0
[0.27.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.26.0...v0.27.0
[0.26.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.25.0...v0.26.0
[0.25.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.24.0...v0.25.0
[0.24.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.23.0...v0.24.0
[0.23.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.22.0...v0.23.0
[0.22.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.21.0...v0.22.0
[0.21.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.20.0...v0.21.0
[0.20.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.19.0...v0.20.0
[0.19.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.18.0...v0.19.0
[0.18.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.16.0...v0.17.0
[0.16.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.15.0...v0.16.0
[0.15.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.9.1...v0.10.0
[0.9.1]: https://github.com/openkakutou/lifebar-editor/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/openkakutou/lifebar-editor/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/openkakutou/lifebar-editor/releases/tag/v0.2.0
