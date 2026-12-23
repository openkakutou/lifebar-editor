// The launch screen: the one sequential step of the app, opening the first
// lifebar of the session (a folder) or starting a new one. No toolbar, since
// there is nothing to navigate to yet, apart from the theme and the language switchers.
// See .ux/screens/launch-screen.md.
import type { WuikLocaleSwitcherElement } from "@openkakutou/web-ui-kit";
import type { LifebarEditorDocument } from "../document/lifebar-document-store.ts";
import { getI18n, onLocaleChange, t } from "../i18n/i18n.ts";
import {
  type LifebarFolderInputViewOptions,
  renderLifebarFolderInput,
} from "../input/lifebar-folder-input-view.ts";
import { renderNewLifebarWizard } from "../wizard/new-lifebar-wizard.ts";
import { createThemeToggle } from "./theme-toggle.ts";

// The app's own brand name -- a proper noun, deliberately never translated.
const APP_TITLE = "Lifebar Editor";

let currentUnsubscribeLocaleChange: (() => void) | undefined;
let currentThemeToggle: { destroy(): void } | undefined;

export function renderLaunchScreen(
  root: HTMLElement,
  input: LifebarFolderInputViewOptions,
  onCreated: (created: LifebarEditorDocument) => void,
): void {
  currentUnsubscribeLocaleChange?.();
  currentUnsubscribeLocaleChange = undefined;
  currentThemeToggle?.destroy();
  root.replaceChildren();

  const frame = document.createElement("div");
  frame.className = "launch-screen";

  const localeSwitcher = document.createElement(
    "wuik-locale-switcher",
  ) as unknown as WuikLocaleSwitcherElement;
  localeSwitcher.className = "locale-switcher";
  localeSwitcher.i18n = getI18n();
  const themeToggle = createThemeToggle();
  currentThemeToggle = themeToggle;
  const tools = document.createElement("div");
  tools.className = "launch-screen__tools";
  tools.append(themeToggle.element, localeSwitcher);

  const card = document.createElement("div");
  card.className = "launch-screen__card";

  const header = document.createElement("header");
  const title = document.createElement("h1");
  title.className = "launch-screen__title";
  title.textContent = APP_TITLE;
  const intro = document.createElement("p");
  intro.className = "launch-screen__intro";
  header.append(title, intro);

  const inputContainer = document.createElement("div");
  renderLifebarFolderInput(inputContainer, input);

  const or = document.createElement("p");
  or.className = "launch-screen__or";
  const wizardContainer = document.createElement("div");
  const features = document.createElement("p");
  features.className = "launch-screen__features";

  function translate(): void {
    localeSwitcher.setAttribute("label", t("app.languageLabel", "Language"));
    intro.textContent = t(
      "launchScreen.intro",
      "Change a MUGEN or Ikemen GO lifebar and save it without breaking it: see it as a match draws it, edit its fields, and every other byte of the file stays as it was.",
    );
    or.textContent = t("launchScreen.or", "or start from nothing");
    features.textContent = t(
      "launchScreen.gist",
      "You get the list of its elements, the preview with the states to try, and the fields of the element you select.",
    );
    renderNewLifebarWizard(wizardContainer, {
      onCreated,
      hasUnsavedChanges: () => false,
    });
  }
  translate();

  card.append(header, inputContainer, or, wizardContainer, features);
  frame.append(tools, card);
  root.appendChild(frame);
  currentUnsubscribeLocaleChange = onLocaleChange(translate);
}
