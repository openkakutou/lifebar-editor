import "@openkakutou/web-ui-kit/tokens.css";
import "@openkakutou/web-ui-kit";
import "./style.css";
import { commandStack } from "./document/command-stack-store.ts";
import {
  type LifebarEditorDocument,
  setLifebarDocument,
} from "./document/lifebar-document-store.ts";
import { setSffSpriteSheet } from "./document/sff-sprite-sheet-store.ts";
import { initAppI18n, onLocaleChange, t } from "./i18n/i18n.ts";
import type { LifebarFolderInputViewOptions } from "./input/lifebar-folder-input-view.ts";
import { renderLaunchScreen } from "./shell/launch-screen.ts";
import { startTheme } from "./shell/theme.ts";
import {
  type WorkspaceHandle,
  type WorkspaceShellOptions,
  renderWorkspaceShell,
} from "./shell/workspace-shell.ts";
import { appVersion } from "./version.ts";

/**
 * `renderApp` is only ever really invoked once per page (from `mount()`),
 * but tests call it repeatedly -- torn down at the top of every call, so a
 * locale-change subscription from a previous call never fires against
 * content no longer on the page.
 */
let currentUnsubscribeLocaleChange: (() => void) | undefined;
let currentWorkspace: WorkspaceHandle | undefined;

// The app's own brand name -- a proper noun, deliberately never translated
// (see .vibe/decisions/009-i18n-integration-approach.md).
const APP_TITLE = "Lifebar Editor";

/**
 * A design token only `web-ui-kit`'s tokens stylesheet defines. Its
 * presence on the given element is used as a proxy for "the stylesheet
 * actually loaded" — if the linked CSS asset 404s or otherwise fails at
 * runtime, this custom property resolves to nothing.
 */
const TOKEN_PROBE = "--wuik-color-bg";

/**
 * Checks whether `web-ui-kit`'s design tokens stylesheet actually applied
 * to `target`, by probing a known custom property it defines. No load/error
 * event listener is needed: the browser blocks a `<script type="module">`'s
 * execution until a preceding `<link rel="stylesheet">` has settled (loaded
 * or failed), so by the time this module runs the stylesheet has already
 * resolved one way or the other — see
 * .vibe/decisions/001-web-ui-kit-scaffold-adoption-and-token-failure-detection.md.
 */
export function designTokensLoaded(
  target: Element = document.documentElement,
): boolean {
  return getComputedStyle(target).getPropertyValue(TOKEN_PROBE).trim() !== "";
}

export interface RenderAppOptions {
  /** Overridable for testing; defaults to the real stylesheet probe. */
  designTokensLoaded?: () => boolean;
}

export interface RenderAppOptions {
  /** Overridable for testing; defaults to the real stylesheet probe. */
  designTokensLoaded?: () => boolean;
  /** Forwarded to the folder input; injectable for testing. */
  input?: Pick<
    LifebarFolderInputViewOptions,
    "fileOptions" | "spriteSheetOptions"
  >;
  /** Forwarded to the workspace; injectable for testing. */
  workspace?: Pick<
    WorkspaceShellOptions,
    | "bridgeOptions"
    | "characterBridgeOptions"
    | "decodePicture"
    | "saveSheetFile"
    | "saveFiles"
    | "fntBridgeOptions"
    | "readFileBytes"
    | "previewDelayMs"
  >;
}

/**
 * Builds the app's root: the launch screen until a first lifebar is loaded
 * (from a folder) or created (by the wizard), then the workspace for the rest
 * of the session -- see .ux/decisions/001-lifebar-editor-structure.md. A
 * lifebar's sprite sheet is resolved from the same folder.
 *
 * If the design tokens stylesheet failed to load at runtime, nothing of the
 * above is mounted and a plain, dependency-free error message is shown.
 */
export function renderApp(
  root: HTMLElement,
  version: string,
  options: RenderAppOptions = {},
): void {
  currentUnsubscribeLocaleChange?.();
  currentUnsubscribeLocaleChange = undefined;
  currentWorkspace?.dispose();
  currentWorkspace = undefined;
  root.replaceChildren();
  document.title = `${APP_TITLE} — v${version}`;

  const tokensLoaded = options.designTokensLoaded ?? designTokensLoaded;
  if (!tokensLoaded()) {
    renderDesignTokensError(root);
    currentUnsubscribeLocaleChange = onLocaleChange(() =>
      renderDesignTokensError(root),
    );
    return;
  }

  let workspace: WorkspaceHandle | undefined;

  function show(doc: LifebarEditorDocument): void {
    commandStack.clear();
    setLifebarDocument(doc);
    if (workspace === undefined) {
      workspace = renderWorkspaceShell(root, version, {
        ...options.workspace,
        input,
        onCreated: (created) => {
          setSffSpriteSheet(null);
          show(created);
        },
      });
      currentWorkspace = workspace;
    }
    workspace.showLifebar();
  }

  const input: LifebarFolderInputViewOptions = {
    ...options.input,
    onLoaded: ({ document: parsed, fileName, source, relativePath, files }) => {
      setSffSpriteSheet(null);
      show({
        fileName,
        document: parsed,
        source,
        folder: { relativePath, files },
      });
    },
    onSpriteSheetResolved: (result) => {
      if (result.status === "success") {
        setSffSpriteSheet({
          fileName: result.fileName,
          sffBytes: result.sffBytes,
          spriteGroups: result.spriteGroups,
        });
      } else {
        setSffSpriteSheet(null);
      }
      workspace?.spriteSheetChanged();
    },
  };

  renderLaunchScreen(root, input, (created) => {
    setSffSpriteSheet(null);
    show(created);
  });
}

/**
 * Deliberately styled with no `web-ui-kit` tokens or custom elements: this
 * renders exactly in the scenario where those failed to load, so it must
 * stay visible without depending on them. Re-invoked (replacing its own
 * previous content) on a locale change, so its text stays live too even
 * though no `<wuik-locale-switcher>` is available in this degraded state --
 * the browser-detected/persisted locale still applies via `t()`.
 */
function renderDesignTokensError(root: HTMLElement): void {
  root.replaceChildren();

  const container = document.createElement("div");
  container.className = "design-tokens-error";

  const heading = document.createElement("h1");
  heading.textContent = t(
    "errors.designTokensFailedHeading",
    "{{title}} failed to load",
    { title: APP_TITLE },
  );
  container.appendChild(heading);

  const body = document.createElement("p");
  body.textContent = t(
    "errors.designTokensFailedBody",
    "The design system's tokens stylesheet didn't load. Try reloading the page; if this keeps happening, please report it.",
  );
  container.appendChild(body);

  root.appendChild(container);
}

/**
 * The built `<script type="module">` tag is emitted before the tokens
 * `<link rel="stylesheet">` tag (Vite's own asset injection order) and
 * module scripts aren't parser-blocked by a *following* stylesheet the way
 * classic scripts are — so probing immediately here could race the
 * stylesheet and false-negative while it's still in flight. `window`'s
 * `load` event is spec-guaranteed to fire only after every stylesheet
 * referenced at parse time has settled, so waiting for it (a no-op if it
 * has already fired) makes the probe accurate.
 *
 * `initAppI18n` is awaited here, before the very first `renderApp` call --
 * never inside `renderApp` itself, which stays synchronous so tests can
 * keep calling it directly with deterministic English defaults (see
 * .vibe/decisions/009-i18n-integration-approach.md). This is also why the
 * real app never flashes English before a persisted locale resolves: the
 * first paint already has the right language.
 */
async function mount(): Promise<void> {
  startTheme();
  await initAppI18n();
  const app = document.querySelector<HTMLDivElement>("#app");
  if (app) {
    renderApp(app, appVersion);
  }
}

if (document.readyState === "complete") {
  void mount();
} else {
  window.addEventListener("load", () => void mount(), { once: true });
}
