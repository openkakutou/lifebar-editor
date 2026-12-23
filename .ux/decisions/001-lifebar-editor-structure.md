---
id: 001
date: 2026-12-23
status: accepted
---

# Structure of the editor: launch screen, then a toolbar over three panes

**Context.** The first version stacked eight panels in one scrolling page: a native folder picker with its status, a "start a new lifebar" panel, a second native picker for the sprite sheet, then every element as a collapsed row, then Save. Checked on GMS, MFJ2, SFZ3, one heavy HD lifebar (VHD) and Ikemen GO's own `fight.def`, in dark and light, at 1440, 1024 and 390 wide, the problems were, worst first:

1. The editor drew nothing of the lifebar. To know where an element sat, or whether `pos = 167,27` was right, the user had to save and open the file in a game.
2. Saving a lifebar nobody had changed asked "Export anyway?" under a 2,600-character line of warnings (GMS, Ikemen GO: 32 items; the others 10 to 17): every `p1.face.spr = 9000,0` was reported as "does not match any sprite in the loaded sheet", though a face is the character's own sprite, never the lifebar's.
3. The sprite sheet had to be picked by hand with a second native picker, although the lifebar's own `[Files]` names it in the folder just loaded; until then every `.spr` field was read-only.
4. A folder with several `.def` files (SFZ3, VHD, Ikemen GO's `data`) asked "which file is the lifebar?" with a row of radio buttons that ran off the screen at 390.
5. The unsaved state was invisible; Save was a "Save / Export" button at the very bottom of the page; Undo and Redo were two grey buttons in the toolbar with nothing to say what they undid.
6. 390 wide: the page scrolled sideways (scroll width 437), and the toolbar cut the language switcher.
7. The page was a long accordion of 40 to 60 collapsed rows: to change the font of one counter, open the right row among 59.

**Options considered.**
- **A: launch screen, then a toolbar over three panes: the elements, the preview large in the middle with the states to try under it, the fields of the selected element (chosen).** The three things the job needs at once, nothing hidden behind a tab: select (list or click in the preview), see where it is drawn, change it, see the result.
- **B: `wuik-tabs` as in the viewer (Preview, Elements, Files).** Editing needs the preview and the fields on screen together; a tab would hide the picture whenever a field is typed in.
- **C: the preview in a floating panel over the page.** Covers what is being edited.

**Decision.** Option A. Under 900px the preview comes first and the elements and the fields share the pane under it, a `wuik-select` at its top picking which one shows; a click in the preview shows the fields of what it selected.

Smaller decisions:
- Toolbar: name of the file, then a tag that always says "Unsaved changes" (with a dot, in bold) or "No unsaved changes"; Undo, Redo, "Open another lifebar…", Save (the one primary action), Shortcuts (a dialog holding the rebinding panel), language. Save's warnings and "Export anyway" go to a notice bar under the toolbar, not inside it.
- "Open another lifebar…" asks first when there are unsaved changes ("Keep editing" / "Discard and open"); the dialog holds the folder input and the wizard. A tab closed on unsaved changes asks too (`beforeunload`).
- Every edit is an undo step; a field commits on change (blur or Enter), trimmed, and keeps the focus: the fields are not drawn again for the edit they come from.
- What is wrong with a value is written next to its field (`error` of the kit's text input and select), and a row of the list carries a warning badge. A face sprite is not checked against the sheet.
- The sprite sheet comes from the folder (as in the viewer); "Choose a sheet…" stays for a lifebar the wizard made, and "Browse sprites…" keeps the thumbnail browser, in a dialog.
- A folder with several `.def` files loads its nearest `fight.def` at once (as the viewer does).
- The preview is the viewer's, copied (see `.vibe/decisions/015`), and an edit shows 150 ms after the last one (measured, same decision).

**Rejected.**
- Tabs (B), a floating preview (C).
- A drag handle on the preview now: item 016 (drag an element) needs the click-to-select already here and a way to write a `pos` through `commitEntryEdit`; both exist, so the structure leaves room for it, nothing more was built.
- A theme switch: not asked for; the kit follows no system theme, so the app stays on the kit's default (dark) unless `data-theme` is set.
- Keeping the old accordion beside the new panes "for the fields": two editors of the same values.
