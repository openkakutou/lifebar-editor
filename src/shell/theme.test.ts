import "@openkakutou/web-ui-kit";
import { beforeEach, describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY, createThemeSwitch, startTheme } from "./theme.ts";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("createThemeSwitch", () => {
  it("is the kit's theme switch, remembering the choice under this app's own key", () => {
    const element = createThemeSwitch();

    expect(element.localName).toBe("wuik-theme-switch");
    expect(element.getAttribute("storage-key")).toBe("lifebar-editor-theme");
    expect(THEME_STORAGE_KEY).toBe("lifebar-editor-theme");
  });

  it("is compact: a short word on the button, the long text kept as its name", () => {
    expect(createThemeSwitch().hasAttribute("compact")).toBe(true);
  });
});

describe("startTheme", () => {
  it("sets the remembered theme on the root element, before anything is drawn", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");

    startTheme();

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("follows the system when nothing was chosen", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("light"),
      media: query,
    })) as unknown as typeof window.matchMedia;
    try {
      startTheme();
    } finally {
      window.matchMedia = original;
    }

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
