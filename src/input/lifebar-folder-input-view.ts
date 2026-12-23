// Adapted from lifebar-viewer-web v0.14.0 (src/input/lifebar-folder-input-view.ts): no unrecognized-section warnings, passes the file's bytes on, see .vibe/decisions/015.
// DOM component for backlog item 002 (lifebar folder input): folder
// selection is the only input path -- a `<wuik-file-drop-zone directory>`
// taking a click, a keyboard activation or a dropped folder (the kit walks a
// dropped folder itself) -- not a single-file picker, see
// .vibe/decisions/002-folder-only-input-and-warn-on-unrecognized-sections.md.
// The choice between several `.def` files is a `<wuik-radio-group>` with a
// `<wuik-button>` to confirm it, and "choose a different folder" a ghost
// `<wuik-button>`: every control is a kit component, none a bare native one.
import type { WuikFileDropZoneElement } from "@openkakutou/web-ui-kit";
import { onLocaleChange, t } from "../i18n/i18n.ts";
import type { LifebarDocument } from "../lifebar/document.ts";
import type { GatheredFile } from "./folder-entries.ts";
import {
  type LifebarFolderInputOptions,
  type LifebarFolderInputResult,
  loadLifebarFromChosenEntry,
  loadLifebarFromFolderFiles,
} from "./lifebar-folder-input.ts";
import {
  type SpriteSheetFolderInputOptions,
  type SpriteSheetFolderResult,
  loadSpriteSheetFromFolderFiles,
} from "./sprite-sheet-folder-input.ts";

export interface LifebarFolderInputViewOptions {
  /** Called once a folder's lifebar file has been read and parsed successfully. */
  onLoaded: (result: {
    document: LifebarDocument;
    fileName: string;
    /** The file's original bytes, which a save writes the edits over. */
    source: Uint8Array;
    /** The lifebar file's path among `files`. */
    relativePath: string;
    /** Every file of the picked folder, for what opens the lifebar for composing. */
    files: readonly GatheredFile[];
  }) => void;
  /** Forwarded to the read/parse layer; injectable for testing. */
  fileOptions?: LifebarFolderInputOptions;
  /** Called once the lifebar's sprite sheet has been resolved from the same folder (success, none/multiple found, or an error). */
  onSpriteSheetResolved?: (result: SpriteSheetFolderResult) => void;
  /** Forwarded to the sprite-sheet resolution layer; injectable for testing. */
  spriteSheetOptions?: SpriteSheetFolderInputOptions;
}

type Phase = "idle" | "loading" | "needs-selection" | "done";

/**
 * What the main status line currently shows -- a small tagged description
 * of the situation and its raw parameters, not pre-formatted text. Kept as
 * data (not a string) so a locale change can re-format it in the new
 * language without re-running the load/parse that produced it. See
 * .vibe/decisions/007-i18n-integration-approach.md.
 */
type MainStatus =
  | { kind: "reading" }
  | {
      kind: "success";
      fileName: string;
      sectionCount: number;
    }
  | { kind: "needs-selection"; count: number }
  | { kind: "error"; error: MainStatusError };

type MainStatusError =
  | { kind: "no-files" }
  | { kind: "no-candidate" }
  | { kind: "read-error"; fileName: string; message: string }
  | { kind: "parse-error"; fileName: string; message: string };

type SpriteStatus =
  | { kind: "success"; fileName: string; groupCount: number }
  | { kind: "none-found" }
  | { kind: "multiple-found"; count: number }
  | { kind: "read-error"; fileName: string; message: string }
  | { kind: "setup-error"; message: string }
  | { kind: "parse-error"; fileName: string; message: string };

function sectionWord(count: number): string {
  return count === 1
    ? t("input.sectionWordSingular", "section")
    : t("input.sectionWordPlural", "sections");
}

function groupWord(count: number): string {
  return count === 1
    ? t("input.groupWordSingular", "group")
    : t("input.groupWordPlural", "groups");
}

function formatMainStatusError(error: MainStatusError): string {
  switch (error.kind) {
    case "no-files":
      return t(
        "input.errorNoFiles",
        "This folder is empty — pick a folder that contains the lifebar's .def-style file.",
      );
    case "no-candidate":
      return t(
        "input.errorNoCandidate",
        "No .def-style lifebar file found in this folder — expected one like fight.def.",
      );
    case "read-error":
      return t(
        "input.errorReadFile",
        "Could not read {{fileName}}: {{message}}",
        {
          fileName: error.fileName,
          message: error.message,
        },
      );
    case "parse-error":
      return t(
        "input.errorParseFile",
        "Could not parse {{fileName}}: {{message}}",
        { fileName: error.fileName, message: error.message },
      );
  }
}

function formatMainStatus(status: MainStatus | null): string {
  if (status === null) return "";
  switch (status.kind) {
    case "reading":
      return t("input.reading", "Reading…");
    case "success": {
      return t("input.success", "Loaded {{fileName}} — {{count}} {{word}}.", {
        fileName: status.fileName,
        count: String(status.sectionCount),
        word: sectionWord(status.sectionCount),
      });
    }
    case "needs-selection":
      return t(
        "input.needsSelection",
        "Found {{count}} possible lifebar files — pick which one to load.",
        { count: String(status.count) },
      );
    case "error":
      return formatMainStatusError(status.error);
  }
}

function formatSpriteStatus(status: SpriteStatus | null): string {
  if (status === null) return "";
  switch (status.kind) {
    case "success":
      return t(
        "input.spriteSuccess",
        "Sprite sheet: {{fileName}} ({{count}} {{word}}).",
        {
          fileName: status.fileName,
          count: String(status.groupCount),
          word: groupWord(status.groupCount),
        },
      );
    case "none-found":
      return t(
        "input.spriteNoneFound",
        "No sprite sheet found in this folder.",
      );
    case "multiple-found":
      return t(
        "input.spriteMultipleFound",
        "Multiple sprite sheets found ({{count}}) — not resolved.",
        { count: String(status.count) },
      );
    case "read-error":
      return t(
        "input.spriteReadError",
        "Could not read sprite sheet {{fileName}}: {{message}}.",
        { fileName: status.fileName, message: status.message },
      );
    case "setup-error":
      return t(
        "input.spriteSetupError",
        'The lifebar WASM build isn\'t available ({{message}}). Run "npm run wasm:download:lifebar -- <version>" to fetch it.',
        { message: status.message },
      );
    case "parse-error":
      return t(
        "input.spriteParseError",
        "Could not parse sprite sheet {{fileName}}: {{message}}.",
        { fileName: status.fileName, message: status.message },
      );
  }
}

/** The sentence saying what became of a lifebar's sprite sheet, in the active language. */
export function describeSpriteSheetResult(
  result: SpriteSheetFolderResult,
): string {
  return formatSpriteStatus(toSpriteStatus(result));
}

function isSpriteSheetError(result: SpriteSheetFolderResult): boolean {
  return (
    result.status === "read-error" ||
    result.status === "setup-error" ||
    result.status === "parse-error"
  );
}

function toMainStatusError(
  result: Exclude<
    LifebarFolderInputResult,
    { status: "success" | "needs-selection" }
  >,
): MainStatusError {
  switch (result.status) {
    case "no-files":
      return { kind: "no-files" };
    case "no-candidate":
      return { kind: "no-candidate" };
    case "read-error":
      return {
        kind: "read-error",
        fileName: result.fileName,
        message: result.message,
      };
    case "parse-error":
      return {
        kind: "parse-error",
        fileName: result.fileName,
        message: result.message,
      };
  }
}

function toSpriteStatus(result: SpriteSheetFolderResult): SpriteStatus {
  switch (result.status) {
    case "success":
      return {
        kind: "success",
        fileName: result.fileName,
        groupCount: result.spriteGroups.length,
      };
    case "none-found":
      return { kind: "none-found" };
    case "multiple-found":
      return { kind: "multiple-found", count: result.candidates.length };
    case "read-error":
      return {
        kind: "read-error",
        fileName: result.fileName,
        message: result.message,
      };
    case "setup-error":
      return { kind: "setup-error", message: result.message };
    case "parse-error":
      return {
        kind: "parse-error",
        fileName: result.fileName,
        message: result.message,
      };
  }
}

/**
 * `renderLifebarFolderInput` is called once for the launch screen and again
 * each time the "open another lifebar" dialog opens, and tests call it
 * repeatedly -- torn down at the top of every call, before a fresh one is
 * made, so a locale-change subscription from a previous call never
 * accumulates or fires against content no longer on the page.
 */
let currentUnsubscribeLocaleChange: (() => void) | undefined;

/** Pairs each file the drop zone reports with its path relative to the picked folder's parent. */
function gatheredFilesFrom(detail: {
  files: File[];
  paths?: string[];
}): GatheredFile[] {
  return detail.files.map((file, index) => ({
    file,
    relativePath: detail.paths?.[index] ?? file.name,
  }));
}

/**
 * Renders the folder-based lifebar input into `root`, replacing its
 * previous content.
 */
export function renderLifebarFolderInput(
  root: HTMLElement,
  options: LifebarFolderInputViewOptions,
): void {
  currentUnsubscribeLocaleChange?.();
  currentUnsubscribeLocaleChange = undefined;
  root.replaceChildren();

  let phase: Phase = "idle";
  let mainStatus: MainStatus | null = null;
  let spriteStatus: SpriteStatus | null = null;
  let isError = false;
  let selectedIndex: number | null = null;
  let lastGatheredFiles: GatheredFile[] = [];
  // The selection card's own static labels are re-translated in place on a
  // locale change (see the `onLocaleChange` subscription below) without
  // rebuilding the radios themselves, so an in-progress selection and the
  // confirm button's enabled state survive a language switch untouched.
  let selectionPrompt: HTMLParagraphElement | null = null;
  let selectionGroup: HTMLElement | null = null;
  let selectionConfirmButton: HTMLElement | null = null;

  const panel = document.createElement("div");
  panel.className = "lifebar-folder-input";

  const label = document.createElement("span");
  label.className = "lifebar-folder-input__label";
  const hint = document.createElement("span");
  hint.className = "lifebar-folder-input__hint";

  const dropZone = document.createElement(
    "wuik-file-drop-zone",
  ) as unknown as WuikFileDropZoneElement;
  dropZone.className = "lifebar-folder-input__dropzone";
  dropZone.setAttribute("directory", "");
  dropZone.append(label, hint);

  const selectionContainer = document.createElement("div");
  selectionContainer.className = "lifebar-folder-input__selection";
  selectionContainer.hidden = true;

  const status = document.createElement("div");
  status.className = "lifebar-folder-input__status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const resetButton = document.createElement("wuik-button");
  resetButton.setAttribute("variant", "ghost");
  resetButton.className = "lifebar-folder-input__reset";
  resetButton.dataset.action = "reset";
  resetButton.hidden = true;

  panel.append(dropZone, selectionContainer, status, resetButton);
  root.appendChild(panel);

  function renderStaticText(): void {
    label.textContent = t(
      "input.folderLabel",
      "Select a lifebar folder (containing its .def-style file, e.g. fight.def)",
    );
    hint.textContent = t(
      "input.dropHint",
      "…or drag and drop a lifebar folder here",
    );
    resetButton.textContent = t(
      "input.resetButton",
      "Choose a different folder",
    );
    if (selectionPrompt) {
      selectionPrompt.textContent = t(
        "input.selectionPrompt",
        "Which file is the lifebar?",
      );
    }
    if (selectionGroup) {
      selectionGroup.setAttribute(
        "label",
        t("input.candidateGroupLabel", "Candidate lifebar files"),
      );
    }
    if (selectionConfirmButton) {
      selectionConfirmButton.textContent = t(
        "input.confirmSelection",
        "Load selected file",
      );
    }
  }

  function render(): void {
    dropZone.toggleAttribute("disabled", phase === "loading");
    // The zone shows the error look, not its green accepted one, for a
    // folder the app could not load; the detail stays in the status line.
    if (isError) {
      dropZone.setAttribute(
        "error",
        t("input.errorShort", "This folder could not be loaded."),
      );
    } else {
      dropZone.removeAttribute("error");
    }
    status.classList.toggle("lifebar-folder-input__status--error", isError);
    const mainText = formatMainStatus(mainStatus);
    const spriteText = spriteStatus ? formatSpriteStatus(spriteStatus) : "";
    status.textContent = spriteText ? `${mainText} ${spriteText}` : mainText;
    resetButton.hidden = phase === "idle" || phase === "loading";
    selectionContainer.hidden = phase !== "needs-selection";
  }

  function resetToIdle(): void {
    phase = "idle";
    mainStatus = null;
    spriteStatus = null;
    isError = false;
    selectedIndex = null;
    selectionContainer.replaceChildren();
    selectionPrompt = null;
    selectionGroup = null;
    selectionConfirmButton = null;
    render();
    dropZone.reset();
    dropZone.focus();
  }

  function renderSelection(candidates: GatheredFile[]): void {
    selectionContainer.replaceChildren();
    selectedIndex = null;

    const prompt = document.createElement("p");
    selectionPrompt = prompt;

    const group = document.createElement("wuik-radio-group");
    selectionGroup = group;

    const confirmButton = document.createElement("wuik-button");
    confirmButton.dataset.action = "confirm-selection";
    confirmButton.setAttribute("disabled", "");
    selectionConfirmButton = confirmButton;

    candidates.forEach((candidate, index) => {
      const option = document.createElement("wuik-radio-option");
      option.setAttribute("value", String(index));
      option.textContent = candidate.relativePath;
      group.appendChild(option);
    });

    group.addEventListener("wuik-change", (event) => {
      const value = (event as CustomEvent<{ value: string }>).detail.value;
      selectedIndex = Number(value);
      confirmButton.removeAttribute("disabled");
    });

    confirmButton.addEventListener("click", () => {
      if (selectedIndex === null) return;
      const chosen = candidates[selectedIndex];
      phase = "loading";
      mainStatus = { kind: "reading" };
      isError = false;
      render();
      void finishLoading(
        loadLifebarFromChosenEntry(chosen, options.fileOptions),
      );
    });

    selectionContainer.append(prompt, group, confirmButton);
    renderStaticText();
  }

  async function finishLoading(
    resultPromise: Promise<LifebarFolderInputResult>,
  ): Promise<void> {
    const result = await resultPromise;

    if (result.status === "success") {
      phase = "done";
      isError = false;
      mainStatus = {
        kind: "success",
        fileName: result.fileName,
        sectionCount: result.document.sections.length,
      };
      render();
      options.onLoaded({
        document: result.document,
        fileName: result.fileName,
        source: result.source,
        relativePath: result.relativePath,
        files: lastGatheredFiles,
      });

      const spriteSheetResult = await loadSpriteSheetFromFolderFiles(
        lastGatheredFiles,
        result.document,
        options.spriteSheetOptions,
      );
      spriteStatus = toSpriteStatus(spriteSheetResult);
      isError = isSpriteSheetError(spriteSheetResult);
      render();
      options.onSpriteSheetResolved?.(spriteSheetResult);
      return;
    }

    if (result.status === "needs-selection") {
      phase = "needs-selection";
      isError = false;
      mainStatus = { kind: "needs-selection", count: result.candidates.length };
      renderSelection(result.candidates);
      render();
      return;
    }

    phase = "done";
    isError = true;
    mainStatus = {
      kind: "error",
      error: toMainStatusError(result),
    };
    render();
  }

  function handleGathered(files: GatheredFile[]): void {
    lastGatheredFiles = files;
    phase = "loading";
    mainStatus = { kind: "reading" };
    isError = false;
    render();
    void finishLoading(loadLifebarFromFolderFiles(files, options.fileOptions));
  }

  dropZone.addEventListener("wuik-files-selected", (event) => {
    const detail = (event as CustomEvent<{ files: File[]; paths?: string[] }>)
      .detail;
    handleGathered(gatheredFilesFrom(detail));
  });

  resetButton.addEventListener("click", resetToIdle);

  // Re-formats whatever is currently shown (the static chrome, the
  // main/sprite status text, the selection card's labels) from the state
  // already held above -- never re-running a load/parse -- so an
  // in-progress folder selection or radio pick survives untouched.
  currentUnsubscribeLocaleChange = onLocaleChange(() => {
    renderStaticText();
    render();
  });

  renderStaticText();
  render();
}
