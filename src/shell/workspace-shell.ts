// The workspace (backlog item 015): what the editor shows once a lifebar is
// loaded. A toolbar (the file's name, whether it has unsaved changes, undo,
// redo, open another, save) over three panes: the list of the lifebar's
// elements, the lifebar as a match draws it with the states to try under it,
// and the fields of the selected element. An edit shows in the preview soon
// after (see live-view.ts); the selected element is outlined where the preview
// draws it, a click in the preview selects the element drawn there and a drag
// (or the arrow keys on the preview) moves it. See
// .ux/screens/workspace.md and .ux/decisions/001-lifebar-editor-structure.md.
import type { WuikLocaleSwitcherElement } from "@openkakutou/web-ui-kit";
import {
  type LifebarEditorDocument,
  getLifebarDocument,
  hasUnsavedLifebarChanges,
  onLifebarDocumentChange,
} from "../document/lifebar-document-store.ts";
import {
  type SffSpriteSheetDocument,
  getSffSpriteSheet,
  setSffSpriteSheet,
} from "../document/sff-sprite-sheet-store.ts";
import { addAction } from "../editor/animation-structure.ts";
import { decodePicture } from "../editor/decode-picture.ts";
import { beginElementMove, nudgeElement } from "../editor/element-move.ts";
import { commitEntryEdit } from "../editor/entry-edits.ts";
import { addEntry, removeEntry } from "../editor/entry-structure.ts";
import { findEntryProblem } from "../editor/export-validation.ts";
import {
  type FieldsPanelView,
  renderFieldsPanel,
} from "../editor/fields-panel.ts";
import { fontInsertion, relativeFontPath } from "../editor/font-catalog.ts";
import { createFontPicker } from "../editor/font-picker.ts";
import type { FontPickerData } from "../editor/font-picker.ts";
import { drawFontSample, drawTrueTypeSample } from "../editor/font-sample.ts";
import { renderFontsPanel } from "../editor/fonts-panel.ts";
import { copyToPlayerTwo, missingForPlayerTwo } from "../editor/player-two.ts";
import {
  findPositionEntry,
  nudgeOfKey,
  readLocalcoordWidth,
  shiftPosition,
} from "../editor/reposition.ts";
import { renderSaveExport } from "../editor/save-export.ts";
import { addSection, addableSections } from "../editor/section-structure.ts";
import {
  type FileToSave,
  saveFiles,
  saveSheetFile,
} from "../editor/sheet-file.ts";
import { addPictures } from "../editor/sheet-from-pictures.ts";
import {
  type SpritePicker,
  createSpritePicker,
} from "../editor/sprite-picker.ts";
import { renderUndoRedoControls } from "../editor/undo-redo-controls.ts";
import {
  type EditorElement,
  listEditorElements,
} from "../elements/editor-elements.ts";
import { elementAt } from "../elements/element-at.ts";
import {
  outlineOfElement,
  ownerOfElement,
} from "../elements/element-bounds.ts";
import {
  detectFaceScale,
  detectFeatures,
} from "../elements/lifebar-elements.ts";
import { getI18n, onLocaleChange, t } from "../i18n/i18n.ts";
import { renderLifebarFolderInput } from "../input/lifebar-folder-input-view.ts";
import type { LifebarFolderInputViewOptions } from "../input/lifebar-folder-input-view.ts";
import { readFileAsBytes } from "../input/sprite-sheet-folder-input.ts";
import { loadSpriteSheetFromFile } from "../input/sprite-sheet-input.ts";
import { parseDrawList } from "../preview/draw-list.ts";
import type { Rect } from "../preview/draw-list.ts";
import {
  type LifebarPreview,
  createLifebarPreview,
} from "../preview/lifebar-preview.ts";
import {
  type LifebarFeatures,
  type MatchControls,
  buildMatchState,
  defaultMatchControls,
} from "../preview/match-state.ts";
import { attachPreviewDrag } from "../preview/preview-drag.ts";
import {
  SCREENPACK_SIZES,
  lifebarNamesItsSize,
  screenpackSizeFromFolder,
} from "../preview/screenpack.ts";
import { standInSize } from "../preview/stand-in.ts";
import { renderStateControls } from "../preview/state-controls.ts";
import { type Unsupported, findUnsupported } from "../preview/unsupported.ts";
import { collectViewFiles } from "../preview/view-files.ts";
import { appShortcutManager } from "../shortcuts/app-shortcut-manager.ts";
import { handleAppShortcutKeydown } from "../shortcuts/app-shortcuts.ts";
import { bindShortcutLabel } from "../shortcuts/shortcut-label.ts";
import { renderShortcutsPanelSection } from "../shortcuts/shortcuts-panel-section.ts";
import { renderSpriteBrowser } from "../viewer/sprite-browser.ts";
import {
  isFntLoaded,
  loadFnt,
  trueTypeFileOf,
  writeTrueTypeDef,
} from "../wasm/fnt-bridge.ts";
import {
  type LifebarBridgeOptions,
  type ViewFileProblem,
  closeLifebarView,
  composeLifebarView,
  listViewFonts,
  loadSpriteSheet,
  openLifebarView,
  writeLifebarDefinition,
} from "../wasm/lifebar-bridge.ts";
import { renderNewLifebarWizard } from "../wizard/new-lifebar-wizard.ts";
import { renderAnimationPanel } from "./animation-panel.ts";
import { COMPACT_QUERY, isCompact, setCompactLabel } from "./compact-label.ts";
import {
  type Attention,
  newElementsListView,
  renderElementsList,
} from "./elements-list.ts";
import { createLiveView } from "./live-view.ts";
import {
  type PicturesPanelOptions,
  renderPicturesPanel,
} from "./pictures-panel.ts";
import { createThemeSwitch } from "./theme.ts";

// The app's own brand name -- a proper noun, deliberately never translated
// (see .vibe/decisions/009-i18n-integration-approach.md).
const APP_TITLE = "Lifebar Editor";

/** How long the preview waits after an edit for another before it opens the lifebar again (see .vibe/decisions/015). */
export const PREVIEW_DELAY_MS = 150;

/** Below this width the elements and the fields share one pane, a choice at the top of it. */
const NARROW_VIEWPORT_QUERY = "(max-width: 900px)";

export interface WorkspaceShellOptions {
  /** What the "Open another lifebar" dialog's folder input reports and reads through. */
  input: LifebarFolderInputViewOptions;
  /** The wizard of the "Open another lifebar" dialog made a lifebar. */
  onCreated(created: LifebarEditorDocument): void;
  /** Forwarded to the library bridge for the preview and the save; injectable for testing. */
  bridgeOptions?: LifebarBridgeOptions;
  /** Forwarded to the character library's bridge, which writes a sheet made from pictures; injectable for testing. */
  characterBridgeOptions?: LifebarBridgeOptions;
  /** Reads a PNG's pixels for a sheet made from pictures; defaults to the browser's canvas. */
  decodePicture?: PicturesPanelOptions["decode"];
  /** Saves a sheet made from pictures; defaults to the folder picker or a download. */
  saveSheetFile?: typeof saveSheetFile;
  /** Forwarded to the fnt library's bridge, which writes and reads a TrueType font's `.def`; injectable for testing. */
  fntBridgeOptions?: LifebarBridgeOptions;
  /** Saves the files of a TrueType font chosen by its file; defaults to the folder picker or downloads. */
  saveFiles?: typeof saveFiles;
  /** Reads a file's bytes for the preview; injectable for testing. */
  readFileBytes?: (file: File) => Promise<Uint8Array>;
  /** Wait after an edit before the preview opens the lifebar again; defaults to `PREVIEW_DELAY_MS`. */
  previewDelayMs?: number;
}

export interface WorkspaceHandle {
  /** A lifebar was loaded (the first or a new one, from a folder or the wizard): read it from the store and start over. */
  showLifebar(): void;
  /** The sprite sheet of the lifebar settled, or is gone. */
  spriteSheetChanged(): void;
  /** Stops listening to the page and to the stores. */
  dispose(): void;
}

let currentDispose: (() => void) | undefined;

function textButton(
  variant: string,
  action: string,
  text: string,
): HTMLElement {
  const button = document.createElement("wuik-button");
  button.setAttribute("variant", variant);
  button.dataset.action = action;
  button.textContent = text;
  return button;
}

/** A pane's title: one line of plain heading, with a help hint beside it when the pane has a sentence. */
/** What the preview says of the screenpack size it assumes, in a creator's words. */
function screenpackNote(choice: {
  size: [number, number];
  source: "chosen" | "folder" | "assumed";
  file: string;
}): string {
  const size = `${choice.size[0]} × ${choice.size[1]}`;
  if (choice.source === "folder") {
    return t(
      "preview.screenpackFolder",
      "This lifebar says no size of its own: it is drawn for a screenpack of {{size}}, as {{file}} says.",
      { size, file: choice.file },
    );
  }
  if (choice.source === "chosen") {
    return t(
      "preview.screenpackChosen",
      "This lifebar says no size of its own: it is drawn for a screenpack of {{size}}, the size you chose.",
      { size },
    );
  }
  return t(
    "preview.screenpackAssumed",
    "This lifebar says no size of its own: its screenpack's size is assumed to be {{size}}. Choose the one it is made for.",
    { size },
  );
}

function paneTitle(withHint = false): PaneTitle {
  const row = document.createElement("div");
  row.className = "workspace__title-row";
  const heading = document.createElement("h2");
  heading.className = "workspace__title";
  row.appendChild(heading);
  let hint: HTMLElement | null = null;
  if (withHint) {
    hint = document.createElement("wuik-help-hint");
    row.appendChild(hint);
  }
  return { row, heading, hint };
}

interface PaneTitle {
  row: HTMLElement;
  heading: HTMLElement;
  hint: HTMLElement | null;
}

function attentionOf(
  item: EditorElement,
  loaded: LifebarEditorDocument,
  spriteGroups: SffSpriteSheetDocument["spriteGroups"] | null,
): Attention {
  const section = loaded.document.sections[item.sectionIndex];
  let found: Attention = "none";
  for (const entry of section.entries) {
    const problem = findEntryProblem(entry, spriteGroups);
    if (problem === null) continue;
    if (problem.severity === "blocking") return "error";
    // Without a sheet nothing can be checked: it is the sheet that is missing, not the entry.
    if (spriteGroups !== null) found = "warning";
  }
  return found;
}

function unsupportedName(kind: Unsupported["kind"]): string {
  switch (kind) {
    case "rotation":
      return t("preview.unsupported.rotation", "rotated elements");
    case "truetype":
      return t("preview.unsupported.truetype", "TrueType fonts");
  }
}

/**
 * Renders the workspace into `root`, replacing its previous content, and
 * returns the handle the app uses to tell it about a lifebar and its sprite
 * sheet as they arrive.
 */
export function renderWorkspaceShell(
  root: HTMLElement,
  version: string,
  options: WorkspaceShellOptions,
): WorkspaceHandle {
  currentDispose?.();
  root.replaceChildren();

  const stops: (() => void)[] = [];
  const shell = document.createElement("wuik-app-shell");

  // --- Toolbar --------------------------------------------------------------
  const toolbar = document.createElement("wuik-toolbar");
  toolbar.slot = "toolbar";
  toolbar.setAttribute("role", "banner");
  const toolbarRow = document.createElement("div");
  toolbarRow.className = "workspace__toolbar";

  const brand = document.createElement("div");
  brand.className = "workspace__brand";
  const title = document.createElement("h1");
  title.className = "app-title";
  title.textContent = APP_TITLE;
  const versionLabel = document.createElement("span");
  versionLabel.className = "app-version";
  versionLabel.textContent = `v${version}`;
  brand.append(title, versionLabel);

  const file = document.createElement("div");
  file.className = "workspace__file";
  const fileName = document.createElement("span");
  fileName.className = "workspace__file-name";
  const fileState = document.createElement("wuik-tag");
  fileState.className = "workspace__file-state";
  file.append(fileName, fileState);

  const actions = document.createElement("div");
  actions.className = "workspace__actions";
  const undoRedoHost = document.createElement("div");
  undoRedoHost.className = "app-undo-redo";
  const undoRedo = renderUndoRedoControls(undoRedoHost);
  const openButton = textButton(
    "secondary",
    "open-lifebar",
    t("shell.openLifebar", "Open another lifebar…"),
  );
  const saveHost = document.createElement("div");
  saveHost.className = "workspace__save";
  const notice = document.createElement("div");
  notice.className = "workspace__notice";
  const save = renderSaveExport(saveHost, { statusContainer: notice });
  const localeSwitcher = document.createElement(
    "wuik-locale-switcher",
  ) as unknown as WuikLocaleSwitcherElement;
  localeSwitcher.className = "locale-switcher";
  localeSwitcher.i18n = getI18n();
  const themeSwitch = createThemeSwitch();
  actions.append(
    undoRedoHost,
    openButton,
    saveHost,
    themeSwitch,
    localeSwitcher,
  );
  save.button.setAttribute("variant", "primary");

  stops.push(
    bindShortcutLabel(
      undoRedo.undoButton,
      appShortcutManager,
      "undo",
      t("actions.undo", "Undo"),
    ),
    bindShortcutLabel(
      undoRedo.redoButton,
      appShortcutManager,
      "redo",
      t("actions.redo", "Redo"),
    ),
    bindShortcutLabel(
      save.button,
      appShortcutManager,
      "save-export",
      t("actions.saveExport", "Save"),
    ),
  );

  // Where the buttons wrap to a second row on a phone (see style.css).
  const toolbarBreak = document.createElement("span");
  toolbarBreak.className = "workspace__toolbar-break";
  toolbarRow.append(brand, file, toolbarBreak, actions);
  toolbar.appendChild(toolbarRow);
  shell.appendChild(toolbar);

  // --- Panes ---------------------------------------------------------------
  const main = document.createElement("main");
  main.className = "workspace";
  main.dataset.pane = "fields";

  const paneChoice = document.createElement("wuik-select");
  paneChoice.className = "workspace__pane-choice";
  for (const value of ["elements", "fields"]) {
    const option = document.createElement("option");
    option.value = value;
    paneChoice.appendChild(option);
  }
  paneChoice.setAttribute("value", "fields");

  const elementsPane = document.createElement("div");
  elementsPane.className = "workspace__elements workspace__pane";
  const elementsHeader = paneTitle();
  const elementsBody = document.createElement("div");
  elementsBody.className = "workspace__elements-body";
  const sheetRow = document.createElement("div");
  sheetRow.className = "workspace__sheet";
  // A section the lifebar lacks, added from here: the keys of a lifebar start with its elements.
  const addElementChoice = document.createElement("wuik-select");
  addElementChoice.className = "workspace__add-element";
  elementsPane.append(
    elementsHeader.row,
    elementsBody,
    addElementChoice,
    sheetRow,
  );

  const previewPane = document.createElement("div");
  previewPane.className = "workspace__preview workspace__pane";
  const previewHeader = paneTitle(true);
  // The size of the screenpack the lifebar is made for, offered when the lifebar says no size of its own.
  const screenpackChoice = document.createElement("wuik-select");
  screenpackChoice.className = "workspace__screenpack";
  screenpackChoice.hidden = true;
  for (const [width, height] of SCREENPACK_SIZES) {
    const option = document.createElement("option");
    option.value = `${width}x${height}`;
    option.textContent = `${width} × ${height}`;
    screenpackChoice.appendChild(option);
  }
  previewHeader.row.appendChild(screenpackChoice);
  const stageStatus = document.createElement("p");
  stageStatus.className = "workspace__stage-status";
  stageStatus.setAttribute("role", "status");
  const stage = document.createElement("div");
  stage.className = "workspace__stage";
  // Focusable so the arrow keys can move the selected element from the keyboard.
  stage.tabIndex = 0;
  stage.setAttribute("role", "group");
  const stageNotes = document.createElement("div");
  stageNotes.className = "workspace__stage-notes";
  previewPane.append(previewHeader.row, stageStatus, stage, stageNotes);

  const fieldsPane = document.createElement("div");
  fieldsPane.className = "workspace__fields workspace__pane";
  const fieldsHeader = paneTitle();
  const fieldsDrawn = document.createElement("p");
  fieldsDrawn.className = "workspace__drawn";
  const fieldsBody = document.createElement("div");
  fieldsBody.className = "workspace__fields-body";
  // The right column holds two tabs: the fields of the selected element, and the states to
  // try. Beside the preview and not under it, a state is changed with the preview at its size.
  const sideTabs = document.createElement("wuik-tabs");
  sideTabs.className = "workspace__side-tabs";
  const fieldsTab = document.createElement("wuik-tab-panel");
  fieldsTab.className = "workspace__tab";
  fieldsTab.append(fieldsHeader.row, fieldsDrawn, fieldsBody);
  const statesTab = document.createElement("wuik-tab-panel");
  statesTab.className = "workspace__tab";
  const statesBody = document.createElement("div");
  statesBody.className = "workspace__states-body";
  statesTab.appendChild(statesBody);
  const fontsTab = document.createElement("wuik-tab-panel");
  fontsTab.className = "workspace__tab";
  const fontsBody = document.createElement("div");
  fontsBody.className = "workspace__fonts-body";
  fontsTab.appendChild(fontsBody);
  sideTabs.append(fieldsTab, statesTab, fontsTab);
  fieldsPane.append(sideTabs);

  const shortcutsHost = document.createElement("div");
  const shortcutsPanel = renderShortcutsPanelSection(
    shortcutsHost,
    appShortcutManager,
  );

  main.append(paneChoice, elementsPane, previewPane, fieldsPane);
  const frame = document.createElement("div");
  frame.className = "workspace__frame";
  frame.append(notice, main);
  shell.appendChild(frame);

  // --- Dialogs ---------------------------------------------------------------
  const openDialog = document.createElement("wuik-dialog");
  openDialog.className = "workspace__open-dialog";
  const openHeading = document.createElement("span");
  openHeading.slot = "heading";
  const openBody = document.createElement("div");
  openDialog.append(openHeading, openBody);

  const discardDialog = document.createElement("wuik-dialog");
  const discardHeading = document.createElement("span");
  discardHeading.slot = "heading";
  const discardText = document.createElement("p");
  const discardActions = document.createElement("div");
  discardActions.className = "workspace__dialog-actions";
  const keepButton = textButton(
    "secondary",
    "keep-editing",
    t("shell.discard.keep", "Keep editing"),
  );
  const discardButton = textButton(
    "primary",
    "discard-changes",
    t("shell.discard.discard", "Discard and open"),
  );
  discardActions.append(keepButton, discardButton);
  discardDialog.append(discardHeading, discardText, discardActions);

  const spritesDialog = document.createElement("wuik-dialog");
  spritesDialog.className = "workspace__sprites-dialog";
  const spritesHeading = document.createElement("span");
  spritesHeading.slot = "heading";
  const spritesBody = document.createElement("div");
  spritesDialog.append(spritesHeading, spritesBody);

  const picturesDialog = document.createElement("wuik-dialog");
  picturesDialog.className = "workspace__pictures-dialog";
  const picturesHeading = document.createElement("span");
  picturesHeading.slot = "heading";
  const picturesBody = document.createElement("div");
  picturesDialog.append(picturesHeading, picturesBody);

  const animationDialog = document.createElement("wuik-dialog");
  animationDialog.className = "workspace__animation-dialog";
  const animationHeading = document.createElement("span");
  animationHeading.slot = "heading";
  const animationBody = document.createElement("div");
  animationDialog.append(animationHeading, animationBody);

  const shortcutsDialog = document.createElement("wuik-dialog");
  const shortcutsHeading = document.createElement("span");
  shortcutsHeading.slot = "heading";
  shortcutsDialog.append(shortcutsHeading, shortcutsHost);

  shell.append(
    openDialog,
    discardDialog,
    spritesDialog,
    picturesDialog,
    animationDialog,
    shortcutsDialog,
  );
  root.appendChild(shell);

  // --- State --------------------------------------------------------------
  let items: EditorElement[] = [];
  let selected: number | null = null;
  let controls: MatchControls = defaultMatchControls();
  let features: LifebarFeatures = {
    guard: false,
    stun: false,
    redLife: false,
    action: false,
  };
  let faceScale = 1;
  let shown: LifebarEditorDocument | null = null;
  let ownEdit = false;
  let drawn: Rect | null = null;
  let dragging = false;
  let attentionSignature = "";
  let listView = newElementsListView();
  const fieldsView: FieldsPanelView = { opened: null };
  let listHandle: ReturnType<typeof renderElementsList> | undefined;
  let stageMessage: {
    kind: "opening" | "error" | "blank";
    text?: string;
  } | null = null;
  let unsupported: Unsupported[] = [];
  let preview: LifebarPreview | undefined;
  let previewView: number | undefined;
  let liveView: ReturnType<typeof createLiveView> | undefined;
  let openingToken = 0;
  let sheetBytes: Uint8Array | null = null;
  const readBytes = options.readFileBytes ?? readFileAsBytes;

  // The fonts: what the library says of the open lifebar, and the files it was given.
  let viewFiles: Record<string, Uint8Array> = {};
  let viewDefPath = "fight.def";
  let viewProblems: ViewFileProblem[] = [];
  let folderPaths: string[] = [];

  /** The font files of the folder, by path from the lifebar's folder. */
  function folderFontFiles(): string[] {
    const found: string[] = [];
    for (const path of folderPaths) {
      const lower = path.toLowerCase();
      const bytes = viewFiles[path];
      if (bytes === undefined) continue;
      if (/\.(fnt|ttf|otf)$/.test(lower)) {
        found.push(relativeFontPath(viewDefPath, path));
      } else if (lower.endsWith(".def")) {
        const head = new TextDecoder().decode(bytes.subarray(0, 64));
        if (head.includes("[FNT"))
          found.push(relativeFontPath(viewDefPath, path));
      }
    }
    return found.sort();
  }

  /** The bytes of a font file as `[Files]` names it: from the lifebar's folder, else by its name anywhere in the folder. */
  function fontFileBytes(file: string): Uint8Array | null {
    const slash = viewDefPath.lastIndexOf("/");
    const folder = slash < 0 ? "" : viewDefPath.slice(0, slash + 1);
    const exact = viewFiles[folder + file] ?? viewFiles[file];
    if (exact !== undefined) return exact;
    const base = file.slice(file.lastIndexOf("/") + 1).toLowerCase();
    const found = Object.keys(viewFiles).find(
      (path) => path.slice(path.lastIndexOf("/") + 1).toLowerCase() === base,
    );
    if (found === undefined) return null;
    return viewFiles[found];
  }

  /** The sheet a lifebar names in [Files] (`sff = fight.sff`), `fight.sff` when it names none. */
  function sheetNameOf(): string {
    const files = getLifebarDocument()?.document.sections.find(
      (section) => section.name.trim().toLowerCase() === "files",
    );
    const named = files?.entries
      .find((entry) => entry.key.trim().toLowerCase() === "sff")
      ?.value.trim();
    if (named === undefined || named === "") return "fight.sff";
    return named.slice(named.lastIndexOf("/") + 1);
  }

  /** A sheet made from pictures that was not written to a file yet. */
  let madeSheet: { name: string; bytes: Uint8Array } | null = null;
  let madeNote = "";

  function openPicturesDialog(): void {
    const sheet = getSffSpriteSheet();
    const existing = (sheet?.spriteGroups ?? []).flatMap((group) =>
      group.sprites.map((sprite) => ({
        group: sprite.group,
        image: sprite.image,
      })),
    );
    picturesHeading.textContent = t(
      "pictures.heading",
      "Sprite sheet from pictures",
    );
    renderPicturesPanel(picturesBody, {
      existing,
      hasSheet: sheet !== null,
      decode: options.decodePicture ?? decodePicture,
      onMake: (pictures) => {
        void makeSheet(sheet, pictures);
      },
    });
    picturesDialog.toggleAttribute("open", true);
  }

  /** The panel that makes the action `number` from sprites of the sheet. */
  function openAnimationDialog(number: number): void {
    const sprites = (getSffSpriteSheet()?.spriteGroups ?? []).flatMap((group) =>
      group.sprites.map((sprite) => ({
        group: sprite.group,
        image: sprite.image,
      })),
    );
    animationHeading.textContent = t("animation.heading", "Make an action");
    if (sprites.length === 0) {
      animationBody.textContent = t(
        "animation.noSheet",
        "Load a sprite sheet first: the frames of an action are sprites of it.",
      );
    } else {
      renderAnimationPanel(animationBody, {
        number,
        sprites,
        onMake: (frames) => {
          if (addAction(number, frames)) {
            animationDialog.toggleAttribute("open", false);
            undoRedo.refresh();
          }
        },
      });
    }
    animationDialog.toggleAttribute("open", true);
  }

  async function makeSheet(
    sheet: ReturnType<typeof getSffSpriteSheet>,
    pictures: Parameters<PicturesPanelOptions["onMake"]>[0],
  ): Promise<void> {
    const made = await addPictures(
      sheet?.sffBytes ?? new Uint8Array(0),
      pictures,
      options.characterBridgeOptions,
    );
    const status = picturesBody.querySelector("[role='status']");
    if (!made.ok) {
      if (status !== null) {
        status.textContent = t(
          "pictures.failed",
          "The sheet could not be made: {{error}}",
          { error: made.error },
        );
      }
      return;
    }
    const read = await loadSpriteSheet(made.bytes, options.bridgeOptions);
    if (!read.ok) {
      if (status !== null) status.textContent = read.error;
      return;
    }
    const name = sheet?.fileName ?? sheetNameOf();
    setSffSpriteSheet({
      fileName: name,
      sffBytes: made.bytes,
      spriteGroups: read.spriteGroups,
    });
    viewFiles[sheetPathOf(name)] = made.bytes;
    madeSheet = { name, bytes: made.bytes };
    madeNote = "";
    picturesDialog.toggleAttribute("open", false);
    handle.spriteSheetChanged();
    liveView?.refresh();
  }

  /** Where the library looks for the sheet: the `sff` of `[Files]` from the lifebar's folder, else the sheet's own name. */
  function sheetPathOf(fileName: string): string {
    const files = getLifebarDocument()?.document.sections.find(
      (section) => section.name.trim().toLowerCase() === "files",
    );
    const named = files?.entries
      .find((entry) => entry.key.trim().toLowerCase() === "sff")
      ?.value.trim();
    const slash = viewDefPath.lastIndexOf("/");
    const folder = slash < 0 ? "" : viewDefPath.slice(0, slash + 1);
    return folder + (named === undefined || named === "" ? fileName : named);
  }

  function fontsData(): FontPickerData | null {
    const loaded = getLifebarDocument();
    if (loaded === null || previewView === undefined) return null;
    const view = previewView;
    const listed = listViewFonts(view);
    return {
      document: loaded.document,
      problems: viewProblems,
      drawn: listed.ok ? listed.fonts : [],
      drawSample: (canvas, font, bank, text) =>
        drawFontSample(canvas, view, font, bank, text),
      drawTrueType: (canvas, file, text) =>
        drawTrueTypeSample(canvas, fontFileBytes(file), text),
      folderFonts: folderFontFiles(),
      trueTypeFiles: trueTypeFilesOf(loaded.document),
    };
  }

  /** The TrueType file each font .def of [Files] names, by the value written there. */
  function trueTypeFilesOf(
    source: NonNullable<ReturnType<typeof getLifebarDocument>>["document"],
  ): Map<string, string> {
    const found = new Map<string, string>();
    const files = source.sections.find(
      (section) => section.name.trim().toLowerCase() === "files",
    );
    let waiting = false;
    for (const entry of files?.entries ?? []) {
      if (!/^font\d+$/i.test(entry.key.trim())) continue;
      const value = entry.value.trim();
      if (/\.(ttf|otf|fnt|sff)$/i.test(value)) continue;
      const bytes = fontFileBytes(value);
      if (bytes === null) continue;
      if (!isFntLoaded()) {
        waiting = true;
        continue;
      }
      const file = trueTypeFileOf(bytes);
      if (file === null) continue;
      const folder = value.slice(0, value.lastIndexOf("/") + 1);
      found.set(value, folder + file);
    }
    if (waiting) {
      // The library that reads a font .def loads on its own: the tab is drawn again when it is up.
      void loadFnt(options.fntBridgeOptions).then(() => showFonts());
    }
    return found;
  }

  /** The height a TrueType font chosen by its file is drawn at. */
  const TRUETYPE_HEIGHT = 16;
  /** What the library said of a font file it refused, shown in the Fonts tab. */
  let fontsMessage = "";

  /** The files of a TrueType font chosen by its file, not yet written beside the lifebar. */
  let pendingFontFiles: FileToSave[] = [];

  function showFonts(): void {
    const data = fontsData();
    const loaded = getLifebarDocument();
    if (data === null || loaded === null) {
      fontsBody.replaceChildren();
      return;
    }
    renderFontsPanel(fontsBody, {
      ...data,
      mode: "manage",
      onReplace: (font, file) => {
        const entry =
          loaded.document.sections[font.sectionIndex].entries[font.entryIndex];
        commitEntryEdit(font.sectionIndex, font.entryIndex, entry.value, file);
        undoRedo.refresh();
      },
      onAddFont: (file) => {
        const place = fontInsertion(loaded.document);
        if (place === null) return;
        addEntry(place.sectionIndex, place.at, place.key, file);
        undoRedo.refresh();
      },
      message: fontsMessage,
      pendingFiles: pendingFontFiles.map((file) => file.path),
      onSavePending: () => {
        const files = pendingFontFiles;
        void (options.saveFiles ?? saveFiles)(files).then((result) => {
          if (result === "cancelled") return;
          pendingFontFiles = [];
          showFonts();
        });
      },
      onAddFile: (font, file) => {
        void readBytes(file).then(async (bytes) => {
          const path = `font/${file.name}`;
          viewFiles[path] = bytes;
          folderPaths = [...folderPaths.filter((p) => p !== path), path];
          let name = relativeFontPath(viewDefPath, path);
          if (/\.(ttf|otf)$/i.test(file.name)) {
            // Ikemen GO reads a font .def that names the TrueType file, not the file: the fnt library writes it.
            const base = file.name.slice(0, file.name.lastIndexOf("."));
            const defPath = `font/${base}.def`;
            const made = await writeTrueTypeDef(
              { file: file.name, sizeY: TRUETYPE_HEIGHT },
              options.fntBridgeOptions,
            );
            if (!made.ok) {
              fontsMessage = made.error;
              showFonts();
              return;
            }
            fontsMessage = "";
            const defBytes = made.bytes;
            viewFiles[defPath] = defBytes;
            folderPaths = [
              ...folderPaths.filter((p) => p !== defPath),
              defPath,
            ];
            pendingFontFiles = [
              ...pendingFontFiles.filter(
                (pending) => pending.path !== defPath && pending.path !== path,
              ),
              { path: defPath, bytes: defBytes },
              { path, bytes },
            ];
            name = relativeFontPath(viewDefPath, defPath);
          }
          if (/\.sff$/i.test(file.name)) {
            liveView?.refresh();
            return;
          }
          if (font === null) {
            const place = fontInsertion(loaded.document);
            if (place === null) return;
            addEntry(place.sectionIndex, place.at, place.key, name);
          } else {
            const entry =
              loaded.document.sections[font.sectionIndex].entries[
                font.entryIndex
              ];
            commitEntryEdit(
              font.sectionIndex,
              font.entryIndex,
              entry.value,
              name,
            );
          }
          undoRedo.refresh();
          // The list of files to write beside the lifebar shows at once.
          showFonts();
        });
      },
    });
  }

  const fontPicker = createFontPicker({ data: fontsData });

  const spritePicker: SpritePicker = createSpritePicker({
    getSheet: () => getSffSpriteSheet(),
  });

  function spriteGroups(): SffSpriteSheetDocument["spriteGroups"] | null {
    return getSffSpriteSheet()?.spriteGroups ?? null;
  }

  function selectedItem(): EditorElement | null {
    if (selected === null) return null;
    return items[selected] ?? null;
  }

  // --- Preview ----------------------------------------------------------------
  function showStageStatus(): void {
    stageStatus.hidden = stageMessage === null;
    if (stageMessage === null) {
      stageStatus.textContent = "";
      return;
    }
    if (stageMessage.kind === "opening") {
      stageStatus.textContent = t("preview.opening", "Opening the lifebar…");
    } else if (stageMessage.kind === "blank") {
      stageStatus.textContent = t(
        "preview.blank",
        "The preview draws nothing of this lifebar: it composes the sections of Ikemen GO's format ([Lifebar], [Powerbar], [Face], …) from the lifebar's sprite sheet and fonts, and finds nothing to compose here.",
      );
    } else {
      stageStatus.textContent = t(
        "preview.error",
        "The lifebar could not be drawn: {{message}}",
        { message: stageMessage.text ?? "" },
      );
    }
  }

  /** The size the preview opens a lifebar with no size of its own at, and where it comes from. */
  interface ScreenpackChoice {
    size: [number, number];
    source: "chosen" | "folder" | "assumed";
    file: string;
  }
  let screenpack: ScreenpackChoice = {
    size: [320, 240],
    source: "assumed",
    file: "",
  };
  const SCREENPACK_KEY = "lifebar-editor-screenpack";

  function readChosenScreenpack(): [number, number] | null {
    const saved = window.localStorage.getItem(SCREENPACK_KEY);
    const found = SCREENPACK_SIZES.find(
      ([width, height]) => `${width}x${height}` === saved,
    );
    if (found === undefined) return null;
    return [found[0], found[1]];
  }

  function chooseScreenpack(
    defPath: string,
    given: Record<string, Uint8Array>,
  ): void {
    const chosen = readChosenScreenpack();
    if (chosen !== null) {
      screenpack = { size: chosen, source: "chosen", file: "" };
      return;
    }
    const decoder = new TextDecoder();
    const found = screenpackSizeFromFolder(
      defPath,
      Object.keys(given),
      (path) => {
        const bytes = given[path];
        if (bytes === undefined) return null;
        return decoder.decode(bytes);
      },
    );
    if (found !== null) {
      screenpack = { size: found.size, source: "folder", file: found.file };
      return;
    }
    screenpack = { size: [320, 240], source: "assumed", file: "" };
  }

  function showScreenpackChoice(): void {
    const loaded = getLifebarDocument();
    const needed = loaded !== null && !lifebarNamesItsSize(loaded.document);
    screenpackChoice.hidden = !needed;
    screenpackChoice.setAttribute(
      "aria-label",
      t(
        "preview.screenpackLabel",
        "Size of the screenpack this lifebar is made for",
      ),
    );
    screenpackChoice.setAttribute(
      "value",
      `${screenpack.size[0]}x${screenpack.size[1]}`,
    );
  }

  screenpackChoice.addEventListener("wuik-change", (event) => {
    const value = String(
      (event as CustomEvent<{ value: string }>).detail.value,
    );
    window.localStorage.setItem(SCREENPACK_KEY, value);
    const [width, height] = value.split("x").map(Number);
    screenpack = { size: [width, height], source: "chosen", file: "" };
    showScreenpackChoice();
    showStageNotes();
    liveView?.refresh();
  });

  function showStageNotes(): void {
    stageNotes.replaceChildren();
    const loaded = getLifebarDocument();
    if (loaded !== null && !lifebarNamesItsSize(loaded.document)) {
      const size = document.createElement("p");
      size.dataset.note = "screenpack";
      size.textContent = screenpackNote(screenpack);
      stageNotes.appendChild(size);
    }
    if (preview === undefined) return;
    const standIn = document.createElement("p");
    standIn.textContent = t(
      "preview.standIn",
      "Portraits are a stand-in drawn by the editor, not a character's own.",
    );
    stageNotes.appendChild(standIn);
    if (unsupported.length === 0) return;
    const line = document.createElement("p");
    line.textContent = t(
      "preview.unsupportedLine",
      "This lifebar also asks for {{what}}, which the preview does not draw.",
      {
        what: unsupported.map((item) => unsupportedName(item.kind)).join(", "),
      },
    );
    stageNotes.appendChild(line);
  }

  /** What the preview outlines for the element of `item` in the mode shown, `null` for nothing. */
  function outlineOf(item: EditorElement) {
    return outlineOfElement(
      item.element,
      items.map((entry) => entry.element),
      controls.mode,
    );
  }

  function applyOutline(): void {
    if (preview === undefined) return;
    const item = selectedItem();
    if (item === null) {
      preview.setOutline(null);
      return;
    }
    preview.setOutline(outlineOf(item));
  }

  function showDrawn(): void {
    const item = selectedItem();
    if (item === null) {
      fieldsDrawn.textContent = "";
      return;
    }
    if (
      ownerOfElement(item.element) === null &&
      item.element.sprites.length === 0
    ) {
      fieldsDrawn.textContent = t(
        "fields.noOutline",
        "The preview does not draw this section, and it names no sprite, so there is no outline for it.",
      );
      return;
    }
    if (drawn === null) {
      fieldsDrawn.textContent = t(
        "fields.notDrawn",
        "The preview does not draw this element in the state shown.",
      );
      return;
    }
    let text = t(
      "fields.drawnAt",
      "Drawn at {{x}}, {{y}} ({{w}} × {{h}}) in the preview.",
      {
        x: String(Math.round(drawn.x)),
        y: String(Math.round(drawn.y)),
        w: String(Math.round(drawn.w)),
        h: String(Math.round(drawn.h)),
      },
    );
    if (!isMovable(item)) {
      text = `${text} ${t(
        "fields.notMovable",
        "It writes no pos of its own as two whole numbers, so it cannot be dragged in the preview.",
      )}`;
    }
    fieldsDrawn.textContent = text;
  }

  /** Puts a newly opened view on the stage, the old one going once the new one has had time to draw. */
  function swapPreview(view: number, sheet: Uint8Array | null): void {
    const previous = preview;
    const previousView = previewView;
    previewView = view;
    preview = createLifebarPreview({
      stage,
      view,
      sheet,
      controls,
      features,
      faceSize: standInSize(faceScale),
      startTick: previous?.currentTick() ?? 0,
      onOutline: (bounds) => {
        drawn = bounds;
        showDrawn();
      },
      onBlank: (blank) => {
        if (blank) {
          stageMessage = { kind: "blank" };
        } else {
          stageMessage = null;
        }
        showStageStatus();
      },
      onProblem: (message) => {
        if (message === null) {
          stageMessage = null;
        } else {
          stageMessage = { kind: "error", text: message };
        }
        showStageStatus();
      },
    });
    applyOutline();
    preview.wake();
    showStageNotes();
    if (previous === undefined) return;
    // Two frames: the old picture stays until the new one is on the canvas.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        previous.destroy();
        if (previousView !== undefined) closeLifebarView(previousView);
      });
    });
  }

  function closePreview(): void {
    liveView?.stop();
    liveView = undefined;
    preview?.destroy();
    preview = undefined;
    if (previewView !== undefined) closeLifebarView(previewView);
    previewView = undefined;
    drawn = null;
  }

  async function openPreview(loaded: LifebarEditorDocument): Promise<void> {
    openingToken += 1;
    const token = openingToken;
    let defPath = "fight.def";
    let files: Record<string, Uint8Array> = {};
    folderPaths = [];
    viewProblems = [];
    let unreadable: string[] = [];
    let textOf: (name: string) => string | null = () => null;
    if (loaded.folder !== undefined) {
      defPath = loaded.folder.relativePath;
      const collected = await collectViewFiles(
        loaded.folder.files,
        defPath,
        readBytes,
      );
      files = collected.files;
      folderPaths = loaded.folder.files.map((entry) => entry.relativePath);
      unreadable = collected.unreadable;
      textOf = collected.textOf;
    }
    if (token !== openingToken) return;
    if (unreadable.length > 0) {
      stageMessage = {
        kind: "error",
        text: t("preview.unreadable", "could not read {{files}}", {
          files: unreadable.join(", "),
        }),
      };
      showStageStatus();
    }
    unsupported = findUnsupported(
      new TextDecoder().decode(loaded.source),
      textOf,
    );
    viewFiles = files;
    chooseScreenpack(defPath, files);
    showScreenpackChoice();
    viewDefPath = defPath;
    liveView = createLiveView({
      defPath,
      files,
      source: loaded.source,
      getDocument: () => loaded.document,
      delayMs: options.previewDelayMs ?? PREVIEW_DELAY_MS,
      write: (source, document) =>
        writeLifebarDefinition(source, document, options.bridgeOptions),
      open: (path, given) =>
        openLifebarView(path, given, options.bridgeOptions, screenpack.size),
      close: (view) => {
        closeLifebarView(view);
      },
      onOpened: (view, info) => {
        sheetBytes = files[info.sheet] ?? null;
        viewProblems = info.problems;
        swapPreview(view, sheetBytes);
        showFonts();
      },
      onProblem: (message) => {
        if (message === null) {
          if (stageMessage?.kind === "error") stageMessage = null;
        } else {
          stageMessage = { kind: "error", text: message };
        }
        showStageStatus();
      },
    });
    liveView.refresh();
  }

  // --- The preview: a click selects what is drawn there, a drag moves it --------------
  function isMovable(item: EditorElement): boolean {
    const loaded = getLifebarDocument();
    if (loaded === null) return false;
    const index = findPositionEntry(
      loaded.document,
      item.sectionIndex,
      item.element.player,
    );
    if (index === null) return false;
    const entry = loaded.document.sections[item.sectionIndex].entries[index];
    return shiftPosition(entry.value, 0, 0) !== null;
  }

  /**
   * The index of the element drawn at that point of the page, `null` when none;
   * the selected one when `preferSelected` and its box holds the point.
   */
  function elementUnder(
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
    preferSelected = false,
  ): number | null {
    if (preview === undefined || previewView === undefined) return null;
    const box = canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    const x = ((clientX - box.left) / box.width) * 320;
    const y = ((clientY - box.top) / box.height) * 240;
    const tick = preview.currentTick();
    const state = JSON.stringify(
      buildMatchState(controls, features, tick, standInSize(faceScale)),
    );
    const composed = composeLifebarView(previewView, state, tick);
    if (!composed.ok) return null;
    const parsed = parseDrawList(composed.list);
    if (!parsed.ok) return null;
    return elementAt(
      parsed.list,
      items.map((item) => item.element),
      controls.mode,
      x,
      y,
      preferSelected ? selected : null,
    );
  }

  stage.addEventListener("click", (event) => {
    const canvas = (event.target as HTMLElement).closest("canvas");
    if (canvas === null) return;
    const index = elementUnder(canvas, event.clientX, event.clientY);
    if (index === null) return;
    selectElement(index, true);
  });

  const stopDrag = attachPreviewDrag(stage, {
    elementAt: (canvas, clientX, clientY) =>
      elementUnder(canvas, clientX, clientY, true),
    localWidth: () => {
      const loaded = getLifebarDocument();
      if (loaded === null) return 320;
      return readLocalcoordWidth(loaded.document);
    },
    begin: (index) => {
      const item = items[index];
      if (item === undefined) return null;
      const session = beginElementMove(item.sectionIndex, item.element.player);
      if (session === null) return null;
      if (selected !== index) selectElement(index, false, false);
      stage.focus({ preventScroll: true });
      dragging = true;
      return {
        move: (dx, dy) => session.move(dx, dy),
        commit: () => {
          dragging = false;
          session.commit();
          undoRedo.refresh();
        },
        cancel: () => {
          dragging = false;
          session.cancel();
          liveView?.refresh();
        },
      };
    },
  });
  stops.push(stopDrag);

  // The arrows move the selected element by one unit, ten with Shift. Only from
  // the preview itself: the list and the text fields keep their own arrows.
  stage.addEventListener("keydown", (event) => {
    if (event.target !== stage) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = nudgeOfKey(event.key, event.shiftKey);
    if (step === null) return;
    const item = selectedItem();
    if (item === null) return;
    event.preventDefault();
    if (!nudgeElement(item.sectionIndex, item.element.player, step)) return;
    undoRedo.refresh();
  });

  // --- List, fields, controls ----------------------------------------------------
  function refreshControls(): void {
    renderStateControls(statesBody, {
      controls,
      features,
      currentTick: () => preview?.currentTick() ?? 0,
      prepareCall: (name) => preview?.prepareCall(name),
      prepareMessage: (side, id) => preview?.prepareMessage(side, id),
      onChange: () => {
        applyOutline();
        preview?.wake();
      },
    });
  }

  function signatureOf(loaded: LifebarEditorDocument): string {
    const groups = spriteGroups();
    return items.map((item) => attentionOf(item, loaded, groups)).join(",");
  }

  /** The sections the lifebar lacks, offered by the select under the list. */
  function showAddElement(): void {
    const loaded = getLifebarDocument();
    addElementChoice.replaceChildren();
    const label = t("elements.addElement", "Add an element…");
    addElementChoice.setAttribute("aria-label", label);
    addElementChoice.appendChild(new Option(label, ""));
    const missing = loaded === null ? [] : addableSections(loaded.document);
    for (const template of missing) {
      addElementChoice.appendChild(new Option(template.name, template.name));
    }
    addElementChoice.hidden = missing.length === 0;
    addElementChoice.setAttribute("value", "");
  }

  addElementChoice.addEventListener("wuik-change", (event) => {
    const name = String((event as CustomEvent<{ value: string }>).detail.value);
    if (name === "") return;
    addSection(name);
    undoRedo.refresh();
  });

  function refreshList(): void {
    const loaded = getLifebarDocument();
    if (loaded === null) return;
    const groups = spriteGroups();
    attentionSignature = signatureOf(loaded);
    listHandle = renderElementsList(elementsBody, {
      items,
      attention: (item) => attentionOf(item, loaded, groups),
      onSelect: (index) => selectElement(index, false),
      view: listView,
    });
    listHandle.select(selected);
  }

  /** The title of the fields: the selected element's name, nothing (no row) while none is selected. */
  function showFieldsTitle(text: string): void {
    fieldsHeader.heading.textContent = text;
    fieldsHeader.row.hidden = text === "";
  }

  function refreshFields(): void {
    const loaded = getLifebarDocument();
    const item = selectedItem();
    fieldsBody.replaceChildren();
    if (loaded === null || item === null) {
      const hint = document.createElement("wuik-empty-state");
      hint.className = "workspace__hint";
      hint.setAttribute(
        "heading",
        t("fields.noElement", "No element selected"),
      );
      hint.textContent = t(
        "fields.select",
        "Select an element in the list, or click it in the preview, to change its fields.",
      );
      fieldsBody.appendChild(hint);
      showFieldsTitle("");
      showDrawn();
      return;
    }
    const name = item.element.name;
    if (item.element.player === null) {
      showFieldsTitle(name);
    } else {
      const n = String(item.element.player);
      if (item.element.team) {
        showFieldsTitle(
          t("fields.headingTeam", "{{name}}, team {{n}}", { name, n }),
        );
      } else {
        showFieldsTitle(
          t("fields.headingPlayer", "{{name}}, player {{n}}", { name, n }),
        );
      }
    }
    renderFieldsPanel(fieldsBody, {
      document: loaded.document,
      sectionIndex: item.sectionIndex,
      player: item.element.player,
      spriteGroups: spriteGroups(),
      spritePicker,
      fontPicker,
      team: item.element.team,
      view: fieldsView,
      onAddEntry: (sectionIndex, at, key, value) => {
        addEntry(sectionIndex, at, key, value);
        undoRedo.refresh();
      },
      onRemoveEntry: (sectionIndex, entryIndex) => {
        removeEntry(sectionIndex, entryIndex);
        undoRedo.refresh();
      },
      onMakeAction: (number) => openAnimationDialog(number),
      copyToPlayerTwo: {
        missing: missingForPlayerTwo(item.sectionIndex),
        run: () => {
          copyToPlayerTwo(item.sectionIndex);
          undoRedo.refresh();
        },
      },
      onEntryChange: (sectionIndex, entryIndex, oldValue, newValue) => {
        ownEdit = true;
        commitEntryEdit(sectionIndex, entryIndex, oldValue, newValue);
        ownEdit = false;
        // The stack records the step only after it ran, which is when the document told us.
        undoRedo.refresh();
      },
    });
    showDrawn();
  }

  /** Brings the fields tab forward (the kit's `select`: no focus move). */
  function showFieldsTab(): void {
    sideTabs.select(0);
  }

  function selectElement(
    index: number | null,
    fromPreview: boolean,
    showFields = true,
  ): void {
    // Another element opens its own first group, the ones opened for the last are not the same parts.
    if (selected !== index) fieldsView.opened = null;
    selected = index;
    listHandle?.select(index);
    drawn = null;
    applyOutline();
    refreshFields();
    // A drag keeps the tab it started in: the states may be what is being tried.
    if (showFields && index !== null) showFieldsTab();
    if (fromPreview && index !== null) {
      // On a narrow screen the click shows the fields of what it selected.
      setPane("fields");
    }
  }

  function setPane(pane: string): void {
    main.dataset.pane = pane;
    paneChoice.setAttribute("value", pane);
  }

  function refreshSheetRow(): void {
    sheetRow.replaceChildren();
    const sheet = getSffSpriteSheet();
    const label = document.createElement("span");
    label.className = "workspace__sheet-name";
    if (sheet === null) {
      label.textContent = t("sheet.none", "No sprite sheet loaded");
    } else {
      label.textContent = t(
        "sheet.loaded",
        "Sprite sheet {{fileName}} ({{count}} groups)",
        { fileName: sheet.fileName, count: String(sheet.spriteGroups.length) },
      );
    }
    label.title = label.textContent;
    const choose = document.createElement("wuik-file-button");
    choose.setAttribute("accept", ".sff");
    choose.setAttribute("variant", "secondary");
    choose.textContent = t("sheet.choose", "Choose a sheet…");
    choose.addEventListener("wuik-files-selected", (event) => {
      const files = (event as CustomEvent<{ files: File[] }>).detail.files;
      const chosen = files[0];
      if (chosen === undefined) return;
      void loadSpriteSheetFromFile(chosen, {
        bridgeOptions: options.bridgeOptions,
      }).then((result) => {
        if (result.status !== "success") {
          label.textContent = result.message;
          return;
        }
        setSffSpriteSheet({
          fileName: result.fileName,
          sffBytes: result.sffBytes,
          spriteGroups: result.spriteGroups,
        });
        // The library reads the sheet the lifebar's [Files] names: give it this one
        // under that name, so the preview draws what the person chose without a reload.
        viewFiles[sheetPathOf(result.fileName)] = result.sffBytes;
        handle.spriteSheetChanged();
        liveView?.refresh();
      });
    });
    sheetRow.append(label, choose);
    const pictures = textButton(
      "secondary",
      "pictures-sheet",
      sheet === null
        ? t("pictures.new", "New sheet from pictures…")
        : t("pictures.addPictures", "Add pictures…"),
    );
    pictures.addEventListener("click", openPicturesDialog);
    sheetRow.appendChild(pictures);
    if (madeSheet !== null && sheet !== null) {
      const made = madeSheet;
      const save = textButton(
        "primary",
        "save-sheet",
        t("pictures.saveSheet", "Save the sheet beside the lifebar…"),
      );
      save.addEventListener("click", () => {
        void (options.saveSheetFile ?? saveSheetFile)(
          made.name,
          made.bytes,
        ).then((result) => {
          if (result === "cancelled") return;
          const key =
            result === "saved"
              ? "pictures.sheetSaved"
              : "pictures.sheetDownloaded";
          madeNote = t(
            key,
            result === "saved"
              ? "{{name}} saved."
              : "{{name}} downloaded: put it beside the lifebar file.",
            { name: made.name },
          );
          if (result === "saved") madeSheet = null;
          refreshSheetRow();
        });
      });
      sheetRow.appendChild(save);
    }
    if (madeNote !== "") {
      const note = document.createElement("span");
      note.className = "workspace__sheet-note";
      note.setAttribute("role", "status");
      note.textContent = madeNote;
      sheetRow.appendChild(note);
    }
    if (sheet !== null) {
      const browse = textButton(
        "secondary",
        "browse-sprites",
        t("sheet.browse", "Browse sprites…"),
      );
      browse.addEventListener("click", () => {
        renderSpriteBrowser(spritesBody, sheet.spriteGroups, sheet.sffBytes, {
          bridgeOptions: options.bridgeOptions,
        });
        spritesDialog.toggleAttribute("open", true);
      });
      sheetRow.appendChild(browse);
    }
  }

  function showFileState(): void {
    const loaded = getLifebarDocument();
    const name = loaded?.fileName ?? "";
    fileName.textContent = name;
    fileName.title = name;
    const dirty = hasUnsavedLifebarChanges();
    fileState.dataset.state = dirty ? "unsaved" : "saved";
    file.dataset.state = fileState.dataset.state;
    // A short word the toolbar has room for in French too; the full sentence is its name.
    if (dirty) {
      fileState.textContent = t("shell.unsaved", "Unsaved");
      fileState.setAttribute(
        "aria-label",
        t("shell.unsavedLong", "Unsaved changes"),
      );
    } else {
      fileState.textContent = t("shell.saved", "Saved");
      fileState.setAttribute(
        "aria-label",
        t("shell.savedLong", "No unsaved changes"),
      );
    }
    fileState.title = fileState.getAttribute("aria-label") ?? "";
    undoRedo.refresh();
  }

  function translateStaticText(): void {
    elementsHeader.heading.textContent = t("shell.elements", "Elements");
    previewHeader.heading.textContent = t("shell.preview", "Preview");
    if (previewHeader.hint !== null) {
      previewHeader.hint.setAttribute(
        "label",
        t("shell.helpLabel", "Help: {{section}}", {
          section: t("shell.preview", "Preview"),
        }),
      );
      previewHeader.hint.textContent = t(
        "shell.previewHelp",
        "The lifebar as a match draws it. Click an element to select it, drag it to move it.",
      );
    }
    fieldsTab.setAttribute("label", t("shell.fields", "Fields"));
    statesTab.setAttribute(
      "label",
      t("preview.valuesHeading", "States to try"),
    );
    fontsTab.setAttribute("label", t("fonts.tab", "Fonts"));
    openHeading.textContent = t(
      "shell.openDialog.heading",
      "Open another lifebar",
    );
    discardHeading.textContent = t(
      "shell.discard.heading",
      "Discard your changes?",
    );
    discardText.textContent = t(
      "shell.discard.text",
      "{{fileName}} has changes that are not saved. Opening another lifebar drops them.",
      { fileName: getLifebarDocument()?.fileName ?? "" },
    );
    keepButton.textContent = t("shell.discard.keep", "Keep editing");
    discardButton.textContent = t("shell.discard.discard", "Discard and open");
    spritesHeading.textContent = t("shell.spritesHeading", "Sprite sheet");
    shortcutsHeading.textContent = t(
      "shell.shortcutsHeading",
      "Keyboard shortcuts",
    );
    const compact = isCompact();
    setCompactLabel(
      undoRedo.undoButton,
      { full: t("actions.undo", "Undo"), short: "↶", icon: true },
      compact,
    );
    setCompactLabel(
      undoRedo.redoButton,
      { full: t("actions.redo", "Redo"), short: "↷", icon: true },
      compact,
    );
    setCompactLabel(
      openButton,
      {
        full: t("shell.openLifebar", "Open another lifebar…"),
        short: t("shell.openLifebarShort", "Open"),
      },
      compact,
    );
    setCompactLabel(
      shortcutsButton,
      {
        full: t("shell.shortcuts", "Shortcuts"),
        short: t("shell.shortcutsShort", "Keys"),
      },
      compact,
    );
    save.button.textContent = t("actions.saveExport", "Save");
    const choices = Array.from(paneChoice.querySelectorAll("option"));
    choices[0].textContent = t("shell.showElements", "Show the elements");
    choices[1].textContent = t(
      "shell.showFields",
      "Show the fields and the states",
    );
    paneChoice.setAttribute(
      "aria-label",
      t("shell.paneChoice", "Left pane shows"),
    );
    stage.setAttribute(
      "aria-label",
      t(
        "preview.stageLabel",
        "The lifebar as a match draws it. With an element selected, the arrow keys move it by 1 unit, Shift and an arrow by 10.",
      ),
    );
    showStageStatus();
    showStageNotes();
    showFileState();
  }

  // --- Open another lifebar ------------------------------------------------------
  function showOpenDialog(): void {
    renderLifebarFolderInput(openBody, {
      ...options.input,
      onLoaded: (loaded) => {
        openDialog.toggleAttribute("open", false);
        options.input.onLoaded(loaded);
      },
    });
    const wizardHost = document.createElement("div");
    renderNewLifebarWizard(wizardHost, {
      // The question was asked when the dialog was opened.
      hasUnsavedChanges: () => false,
      onCreated: (created) => {
        openDialog.toggleAttribute("open", false);
        options.onCreated(created);
      },
    });
    openBody.appendChild(wizardHost);
    openDialog.toggleAttribute("open", true);
  }

  openButton.addEventListener("click", () => {
    if (openDialog.hasAttribute("open") || discardDialog.hasAttribute("open")) {
      return;
    }
    if (hasUnsavedLifebarChanges()) {
      translateStaticText();
      discardDialog.toggleAttribute("open", true);
      return;
    }
    showOpenDialog();
  });
  keepButton.addEventListener("click", () => {
    discardDialog.toggleAttribute("open", false);
  });
  discardButton.addEventListener("click", () => {
    discardDialog.toggleAttribute("open", false);
    showOpenDialog();
  });
  paneChoice.addEventListener("wuik-change", (event) => {
    setPane((event as CustomEvent<{ value: string }>).detail.value);
  });

  // --- Keyboard ------------------------------------------------------------------
  const onKeydown = (event: KeyboardEvent): void => {
    handleAppShortcutKeydown(event, appShortcutManager, {
      onSaveExport: () => void save.triggerSaveExport(),
      onUndo: () => undoRedo.undo(),
      onRedo: () => undoRedo.redo(),
    });
  };
  window.addEventListener("keydown", onKeydown);
  stops.push(() => window.removeEventListener("keydown", onKeydown));

  // A tab closed on unsaved changes asks first.
  const onBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (!hasUnsavedLifebarChanges()) return;
    event.preventDefault();
  };
  window.addEventListener("beforeunload", onBeforeUnload);
  stops.push(() => window.removeEventListener("beforeunload", onBeforeUnload));

  const shortcutsButton = textButton(
    "ghost",
    "show-shortcuts",
    t("shell.shortcuts", "Shortcuts"),
  );
  shortcutsButton.addEventListener("click", () => {
    shortcutsDialog.toggleAttribute("open", true);
  });
  actions.insertBefore(shortcutsButton, localeSwitcher);
  setCompactLabel(
    shortcutsButton,
    {
      full: t("shell.shortcuts", "Shortcuts"),
      short: t("shell.shortcutsShort", "Keys"),
    },
    isCompact(),
  );
  if (typeof window.matchMedia === "function") {
    const compactQuery = window.matchMedia(COMPACT_QUERY);
    compactQuery.addEventListener("change", translateStaticText);
    stops.push(() =>
      compactQuery.removeEventListener("change", translateStaticText),
    );
  }

  // --- The document changed ----------------------------------------------------------
  stops.push(
    onLifebarDocumentChange(() => {
      const loaded = getLifebarDocument();
      if (loaded === null || loaded !== shown) return;
      items = listEditorElements(loaded.document);
      showAddElement();
      showFileState();
      save.clearStatus();
      if (signatureOf(loaded) !== attentionSignature) refreshList();
      applyOutline();
      if (!ownEdit) refreshFields();
      if (dragging) {
        liveView?.follow();
      } else {
        liveView?.refresh();
      }
    }),
  );

  const unsubscribeLocale = onLocaleChange(() => {
    translateStaticText();
    refreshControls();
    refreshList();
    refreshFields();
    showFonts();
    refreshSheetRow();
  });
  stops.push(unsubscribeLocale);

  const handle: WorkspaceHandle = {
    showLifebar() {
      closePreview();
      stage.replaceChildren();
      stageNotes.replaceChildren();
      const loaded = getLifebarDocument();
      shown = loaded;
      controls = defaultMatchControls();
      features = {
        guard: false,
        stun: false,
        redLife: false,
        action: false,
      };
      faceScale = 1;
      unsupported = [];
      selected = null;
      listView = newElementsListView();
      items = [];
      if (loaded !== null) {
        items = listEditorElements(loaded.document);
        showAddElement();
        features = detectFeatures(loaded.document);
        faceScale = detectFaceScale(loaded.document);
      }
      stageMessage = { kind: "opening" };
      translateStaticText();
      refreshControls();
      refreshList();
      refreshFields();
      refreshSheetRow();
      if (loaded !== null) void openPreview(loaded);
    },
    spriteSheetChanged() {
      refreshSheetRow();
      refreshList();
      refreshFields();
      const loaded = getLifebarDocument();
      if (loaded !== null && loaded === shown) liveView?.refresh();
    },
    dispose() {
      closePreview();
      for (const stop of stops) stop();
      shortcutsPanel.manager = undefined;
      if (currentDispose === handle.dispose) currentDispose = undefined;
    },
  };
  currentDispose = handle.dispose;

  // Narrow viewport: the pane the choice shows follows the viewport.
  if (typeof window.matchMedia === "function") {
    const query = window.matchMedia(NARROW_VIEWPORT_QUERY);
    main.dataset.narrow = String(query.matches);
    const onChange = (event: { matches: boolean }): void => {
      main.dataset.narrow = String(event.matches);
    };
    query.addEventListener("change", onChange);
    stops.push(() => query.removeEventListener("change", onChange));
  }

  return handle;
}
