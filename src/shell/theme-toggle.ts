// The button that switches between the dark and the light theme, on the launch
// screen and in the workspace's toolbar. It says which theme it offers, and
// follows the theme the page shows (`data-theme` on the root element), so two
// of them never disagree.
import { onLocaleChange, t } from "../i18n/i18n.ts";
import { COMPACT_QUERY, isCompact, setCompactLabel } from "./compact-label.ts";
import { type Theme, applyTheme, nextTheme, saveTheme } from "./theme.ts";

export interface ThemeToggle {
  element: HTMLElement;
  /** Stops following the language: call before discarding the button. */
  destroy(): void;
}

function shownTheme(): Theme {
  if (document.documentElement.getAttribute("data-theme") === "light") {
    return "light";
  }
  return "dark";
}

export function createThemeToggle(): ThemeToggle {
  const button = document.createElement("wuik-button");
  button.setAttribute("variant", "ghost");
  button.dataset.action = "toggle-theme";

  function showLabel(): void {
    if (shownTheme() === "dark") {
      setCompactLabel(
        button,
        {
          full: t("shell.themeLight", "Light theme"),
          short: t("shell.themeLightShort", "Light"),
        },
        isCompact(),
      );
    } else {
      setCompactLabel(
        button,
        {
          full: t("shell.themeDark", "Dark theme"),
          short: t("shell.themeDarkShort", "Dark"),
        },
        isCompact(),
      );
    }
  }
  showLabel();
  const compactQuery = window.matchMedia?.(COMPACT_QUERY);
  compactQuery?.addEventListener("change", showLabel);

  button.addEventListener("click", () => {
    const theme = nextTheme(shownTheme());
    applyTheme(theme);
    try {
      saveTheme(window.localStorage, theme);
    } catch {
      // Storage refused (private mode): the theme still applies for this visit.
    }
    showLabel();
  });

  const stopFollowingLanguage = onLocaleChange(showLabel);
  return {
    element: button,
    destroy() {
      stopFollowingLanguage();
      compactQuery?.removeEventListener("change", showLabel);
    },
  };
}
