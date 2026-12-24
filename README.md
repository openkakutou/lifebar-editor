# lifebar-editor

A read+write editor for a [OpenKakutou](https://github.com/openkakutou) (MUGEN/Ikemen GO-compatible) lifebar: the health bar, power bar, combo counter, and round display UI. It reads and writes the lifebar `.def`-style format through the shared [`lifebar`](https://github.com/openkakutou/lifebar) library's WebAssembly build, which also decodes the sprite sheets used to assign sprites to lifebar elements.

<!-- vibe:begin:features -->
This project is in early-stage development. Available now:

- A standalone desktop app for Windows, Mac and Linux that opens a lifebar `.def` file from your computer, shows its text, and saves your edits back. The web version is unchanged.
- A themed app shell, built on the shared OpenKakutou design system, with a light/dark-aware layout.
- Load a lifebar to edit by selecting or dragging in the folder that contains it — MUGEN and Ikemen GO-specific files alike, read the way Ikemen GO reads them, so real community lifebar packs open, with unrecognized Ikemen extensions preserved rather than dropped. If the folder holds more than one candidate file, you're asked which one to load. A malformed file, or a folder with no matching file, shows a clear error instead of crashing.
- Load a `.sff` sprite sheet and browse its sprites as thumbnails, grouped the way the file organizes them, in preparation for assigning them to lifebar elements. A missing sprite sheet WASM build or a corrupt file shows a clear, specific error instead of failing silently.
- Select any element of the loaded lifebar (life bar, power bar, combo counter, round display, and more) and edit its properties, and assign a sprite to any property that references one by picking it from the loaded sprite sheet. An element that needs a sprite sheet not loaded yet, or that references a sprite the loaded sheet doesn't actually have, is clearly flagged — even before opening it — instead of failing silently or corrupting the file.
- Save/export the edited lifebar as a downloadable file that keeps everything you did not edit — comments, spacing, order, unknown settings, line endings — so saving without changes gives back the exact same file. If a sprite assignment still needs attention, exporting shows a clear warning naming the affected element instead of leaving in-progress work stuck with no way to save it — an explicit "Export anyway" choice is offered. A value that this file format simply can't store safely blocks the export outright until it's fixed, so a file is never silently exported broken.
- Start a brand-new lifebar without loading a file first — blank, or from a bundled starter template with a life bar and power bar already set up. Starting a new one while the current one has unsaved edits asks for confirmation, naming what would be lost.
- Undo and redo any edit made to the loaded lifebar's elements, with dedicated toolbar buttons that show whether either is currently available. Starting or loading a different lifebar clears the undo history.
- Save/Export, Undo, and Redo each have a keyboard shortcut (Ctrl+S, Ctrl+Z, Ctrl+Y by default), shown as a tooltip on their own button. A "Keyboard Shortcuts" panel lets you rebind any of them to a key of your choosing, remembered the next time you open the app. Undo/Redo step aside for a text field's own native undo while you're typing in it; Save/Export always works and never lets the browser's own "Save Page" dialog get in the way.
- Available in English and French. A language switcher in the toolbar changes the displayed language instantly, with no page reload, and remembers your choice the next time you open the app.
<!-- vibe:end:features -->

<!-- vibe:begin:install -->
Requires [Node.js](https://nodejs.org/) `^20.19.0` or `>=22.12.0`.

```sh
npm install
```

Verify the install worked by running the test suite:

```sh
npm test
```

To update dependencies to their latest allowed versions:

```sh
npm update
```

Download a specific version of the `lifebar` library's WebAssembly build (needed to open and save a lifebar and to browse a sprite sheet):

```sh
npm run wasm:download:lifebar -- v0.24.0
```

The `character` library's WebAssembly build writes a sprite sheet made from pictures ("New sheet from pictures…", "Add pictures…"):

```sh
npm run wasm:download:character -- v0.42.0
```

The `fnt` library's build writes and reads the font `.def` of a TrueType file chosen by its file:

```sh
npm run wasm:download:fnt -- v0.5.0
```

Desktop app: download the archive for your system from the latest release, then unzip it and run `lifebar-editor`:

- Windows: [lifebar-editor-windows-amd64.zip](https://github.com/openkakutou/lifebar-editor/releases/latest/download/lifebar-editor-windows-amd64.zip)
- Mac (Apple silicon): [lifebar-editor-macos-arm64.zip](https://github.com/openkakutou/lifebar-editor/releases/latest/download/lifebar-editor-macos-arm64.zip)
- Mac (Intel): [lifebar-editor-macos-amd64.zip](https://github.com/openkakutou/lifebar-editor/releases/latest/download/lifebar-editor-macos-amd64.zip)
- Linux: [lifebar-editor-linux-amd64.tar.gz](https://github.com/openkakutou/lifebar-editor/releases/latest/download/lifebar-editor-linux-amd64.tar.gz)

The Mac apps are built by hand (`.github/workflows/desktop-macos.yml`), so they come after the others, when GitHub has a Mac to give.

The desktop builds are not code-signed yet. macOS may block the first launch; open it from the Finder's right-click menu, or allow it in System Settings under Privacy & Security. Windows SmartScreen may show a warning; choose "More info", then "Run anyway".
<!-- vibe:end:install -->

<!-- vibe:begin:usage -->
Start a local dev server with hot reload:

```sh
npm run dev
```

Build the static site for production (output in `dist/`):

```sh
npm run build
```

Preview a production build locally:

```sh
npm run preview
```

Run the test suite:

```sh
npm test
```

Run the linter/formatter (auto-fixes issues in place):

```sh
npm run lint
```

Run the visual-regression suite (compares real rendered screenshots against committed baselines):

```sh
npm run test:visual
```

Run the desktop app from source (needs Go; on Linux also the GL and X11 development packages):

```sh
cd desktop
go run .
```
<!-- vibe:end:usage -->

<!-- vibe:begin:docs-index -->
- [docs/architecture.md](docs/architecture.md) — how the app is put together: the main modules, the lifebar data model, and how loading a lifebar file or a sprite sheet flows through them.
- [docs/testing.md](docs/testing.md) — how the test suite is structured, including how the lifebar WASM bridge is tested and test-environment quirks worked around.
<!-- vibe:end:docs-index -->
