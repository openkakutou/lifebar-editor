// Save/export (backlog item 005): writes the currently loaded lifebar
// (as edited in place by elements-editor.ts -- same document store object
// reference, no re-parse needed) over its original bytes through the shared
// `lifebar` WASM library, and triggers a browser download of the result: the
// library keeps every byte the user did not edit (comments, spacing, order,
// line endings) and refuses an edit Ikemen GO would read differently. Gated
// by export-validation.ts's two-tier check: a "blocking" problem (a value the
// library's write would refuse) stops the export outright; a "warning"
// problem (an unverified/invalid sprite reference, otherwise harmless to the
// exported file) is shown with an explicit "Export anyway" action instead of
// trapping the user's in-progress work. A write the library refuses, or a
// library that cannot start, is shown as a blocking status carrying its
// message: nothing is downloaded and the document is not marked saved. See
// .vibe/decisions/005-save-export-round-trip-and-validation-gate.md and
// .vibe/decisions/014-lifebar-read-write-through-shared-library.md.
import {
  type LifebarEditorDocument,
  getLifebarDocument as defaultGetLifebarDocument,
  markLifebarDocumentSaved as defaultMarkLifebarDocumentSaved,
} from "../document/lifebar-document-store.ts";
import {
  type SffSpriteSheetDocument,
  getSffSpriteSheet as defaultGetSffSpriteSheet,
} from "../document/sff-sprite-sheet-store.ts";
import { onLocaleChange, t } from "../i18n/i18n.ts";
import { writeLifebarDefinition as defaultWriteLifebar } from "../wasm/lifebar-bridge.ts";
import {
  type ExportProblem,
  findExportProblems as defaultFindExportProblems,
} from "./export-validation.ts";

/** Triggers a browser download of `bytes` as `fileName` via a throwaway
 * object URL. Same shape as the sibling `stage-editor`/`character-editor`
 * apps' own save/export download trigger. */
export function defaultTriggerDownload(
  bytes: Uint8Array,
  fileName: string,
): void {
  const blob = new Blob([bytes as BlobPart], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export interface SaveExportOptions {
  /** Reads the currently loaded lifebar document. Defaults to the real document store; injectable for testing. */
  getLifebarDocument?: () => LifebarEditorDocument | null;
  /** Reads the currently loaded sprite sheet. Defaults to the real document store; injectable for testing. */
  getSffSpriteSheet?: () => SffSpriteSheetDocument | null;
  /** Writes the document over its original bytes. Defaults to the lifebar WASM bridge; injectable for testing. */
  writeLifebar?: typeof defaultWriteLifebar;
  /** Finds export problems in the document. Defaults to the real check; injectable for testing. */
  findExportProblems?: typeof defaultFindExportProblems;
  /** Triggers the browser download. Defaults to the real object-URL download; injectable for testing. */
  triggerDownload?: (bytes: Uint8Array, fileName: string) => void;
  /** Records the written document as saved (clears the unsaved-changes flag the New Lifebar Wizard's discard guard reads). Defaults to the real document store; injectable for testing. */
  markLifebarDocumentSaved?: (written: LifebarEditorDocument) => void;
  /** Where the status line and the "export anyway" action go; defaults to `root`, which then holds the button too. */
  statusContainer?: HTMLElement;
}

function formatProblems(problems: ExportProblem[]): string {
  return problems.map((p) => `${p.sectionName}: ${p.message}`).join(" ");
}

/**
 * What the status line currently shows -- a small tagged description of the
 * situation, not pre-formatted text. Kept as data (not a string) so a
 * locale change can re-format it in the new language without re-running
 * export/validation. `problems`' own `message` text was already translated
 * at the moment `findExportProblems` produced it -- re-formatting here just
 * re-joins those same strings, so a problem message itself only picks up a
 * later language switch on the next click, not retroactively; only the
 * "saved" template and the "export anyway" button's own label are fully
 * live (a write error's `message` is the library's own, in English). See .vibe/decisions/009-i18n-integration-approach.md.
 */
type Status =
  | { kind: "idle" }
  | { kind: "problems"; problems: ExportProblem[] }
  | { kind: "saved"; fileName: string }
  | { kind: "writeError"; fileName: string; message: string };

export interface SaveExportHandle {
  /**
   * Runs the exact same export this button's own click handler runs (same
   * validation gate, same status/"export anyway" behavior) -- for a caller
   * that needs to trigger it from outside a click, e.g. the keyboard
   * shortcut dispatcher (backlog item 008). Resolves once the export has
   * settled (downloaded, blocked or failed); never rejects.
   */
  triggerSaveExport(): Promise<void>;
  /** Empties the status and withdraws "export anyway": what they say is out of date once the document changed. */
  clearStatus(): void;
  /** The rendered button element, for a caller that needs to reflect its live shortcut binding on it (backlog item 008). */
  button: HTMLElement;
}

/** Renders a "Save" button into `root`. Reads the currently
 * loaded document fresh on every click (rather than a stale snapshot),
 * matching the document store's own "single place editor screens read
 * from and write back to" role. */
export function renderSaveExport(
  root: HTMLElement,
  options: SaveExportOptions = {},
): SaveExportHandle {
  root.replaceChildren();

  const getLifebarDocument =
    options.getLifebarDocument ?? defaultGetLifebarDocument;
  const getSffSpriteSheet =
    options.getSffSpriteSheet ?? defaultGetSffSpriteSheet;
  const writeLifebar = options.writeLifebar ?? defaultWriteLifebar;
  const findExportProblems =
    options.findExportProblems ?? defaultFindExportProblems;
  const triggerDownload = options.triggerDownload ?? defaultTriggerDownload;
  const markLifebarDocumentSaved =
    options.markLifebarDocumentSaved ?? defaultMarkLifebarDocumentSaved;

  const statusContainer = options.statusContainer ?? root;
  statusContainer.replaceChildren();

  const button = document.createElement("wuik-button");
  button.dataset.action = "save-export";
  button.textContent = t("actions.saveExport", "Save");

  const status = document.createElement("p");
  status.className = "save-export__status";
  status.setAttribute("role", "status");

  let exportAnywayButton: HTMLElement | null = null;
  let currentStatus: Status = { kind: "idle" };

  function applyStatus(): void {
    switch (currentStatus.kind) {
      case "idle":
        status.textContent = "";
        return;
      case "problems":
        status.textContent = formatProblems(currentStatus.problems);
        return;
      case "saved":
        status.textContent = t("saveExport.saved", "Saved {{fileName}}.", {
          fileName: currentStatus.fileName,
        });
        return;
      case "writeError":
        status.textContent = t(
          "saveExport.writeError",
          "Could not save {{fileName}}: {{message}}",
          { fileName: currentStatus.fileName, message: currentStatus.message },
        );
        return;
    }
  }

  const doExport = async (doc: LifebarEditorDocument): Promise<void> => {
    exportAnywayButton?.remove();
    exportAnywayButton = null;

    let written: Awaited<ReturnType<typeof writeLifebar>>;
    try {
      written = await writeLifebar(doc.source, doc.document);
    } catch (err) {
      // The lifebar WASM module itself could not be brought up.
      const message = err instanceof Error ? err.message : String(err);
      written = { ok: false, error: message };
    }

    if (!written.ok) {
      currentStatus = {
        kind: "writeError",
        fileName: doc.fileName,
        message: written.error,
      };
      applyStatus();
      return;
    }

    triggerDownload(written.bytes, doc.fileName);
    markLifebarDocumentSaved(doc);
    currentStatus = { kind: "saved", fileName: doc.fileName };
    applyStatus();
  };

  async function triggerSaveExport(): Promise<void> {
    exportAnywayButton?.remove();
    exportAnywayButton = null;

    const doc = getLifebarDocument();
    if (doc === null) return;

    const spriteGroups = getSffSpriteSheet()?.spriteGroups ?? null;
    const problems = findExportProblems(doc.document, spriteGroups);
    const blocking = problems.filter((p) => p.severity === "blocking");
    const warnings = problems.filter((p) => p.severity === "warning");

    if (blocking.length > 0) {
      currentStatus = { kind: "problems", problems: blocking };
      applyStatus();
      return;
    }

    if (warnings.length > 0) {
      currentStatus = { kind: "problems", problems: warnings };
      applyStatus();

      const anyway = document.createElement("wuik-button");
      anyway.setAttribute("variant", "secondary");
      anyway.dataset.action = "export-anyway";
      anyway.textContent = t("actions.exportAnyway", "Export anyway");
      anyway.addEventListener("click", () => {
        // The warnings were computed for `doc`: if another document replaced
        // it since, run the whole save (validation included) on the current one.
        if (getLifebarDocument() === doc) {
          void doExport(doc);
        } else {
          void triggerSaveExport();
        }
      });
      exportAnywayButton = anyway;
      statusContainer.appendChild(anyway);
      return;
    }

    await doExport(doc);
  }

  button.addEventListener("click", () => void triggerSaveExport());

  root.appendChild(button);
  statusContainer.appendChild(status);

  // This view is only ever mounted once per app session (see main.ts's
  // renderApp) -- one subscription for its whole lifetime never
  // accumulates. Re-translates the button, the "export anyway" button (if
  // currently shown), and the status text from `currentStatus` in place --
  // never re-running export/validation. See
  // .vibe/decisions/009-i18n-integration-approach.md.
  onLocaleChange(() => {
    button.textContent = t("actions.saveExport", "Save");
    if (exportAnywayButton !== null) {
      exportAnywayButton.textContent = t(
        "actions.exportAnyway",
        "Export anyway",
      );
    }
    applyStatus();
  });

  function clearStatus(): void {
    exportAnywayButton?.remove();
    exportAnywayButton = null;
    currentStatus = { kind: "idle" };
    applyStatus();
  }

  return { triggerSaveExport, clearStatus, button };
}
