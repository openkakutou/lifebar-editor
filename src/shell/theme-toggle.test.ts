import "@openkakutou/web-ui-kit";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { initAppI18n } from "../i18n/i18n.ts";
import { createThemeToggle } from "./theme-toggle.ts";
import { THEME_STORAGE_KEY } from "./theme.ts";

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(() => {
  window.localStorage.clear();
});

describe("createThemeToggle", () => {
  it("offers the light theme while the dark one shows, and the dark one while the light shows", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    const dark = createThemeToggle();
    expect(dark.element.textContent).toBe("Light theme");
    dark.destroy();

    document.documentElement.setAttribute("data-theme", "light");
    const light = createThemeToggle();
    expect(light.element.textContent).toBe("Dark theme");
    light.destroy();
  });

  it("switches the page's theme, remembers it, and offers the other one", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    const toggle = createThemeToggle();

    toggle.element.click();

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(toggle.element.textContent).toBe("Dark theme");
    toggle.element.click();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    toggle.destroy();
  });

  it("still switches the theme for this visit when the browser refuses to store it", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    const toggle = createThemeToggle();
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("denied");
    };
    try {
      toggle.element.click();
    } finally {
      Storage.prototype.setItem = original;
    }

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    toggle.destroy();
  });

  it("says its label in French after a change of language, and stops once destroyed", async () => {
    const instance = await initAppI18n();
    await instance.changeLanguage("en");
    document.documentElement.setAttribute("data-theme", "dark");
    const toggle = createThemeToggle();

    await instance.changeLanguage("fr");
    expect(toggle.element.textContent).toBe("Thème clair");

    toggle.destroy();
    await instance.changeLanguage("en");
    expect(toggle.element.textContent).toBe("Thème clair");
  });
});

describe("createThemeToggle on a phone", () => {
  function pretendCompact(compact: boolean): () => void {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: compact && query.includes("max-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    return () => {
      window.matchMedia = original;
    };
  }

  it("shows a short name and keeps the full one for assistive technology", async () => {
    const instance = await initAppI18n();
    await instance.changeLanguage("en");
    document.documentElement.setAttribute("data-theme", "dark");
    const restore = pretendCompact(true);
    try {
      const toggle = createThemeToggle();
      expect(toggle.element.textContent).toBe("Light");
      expect(toggle.element.getAttribute("aria-label")).toBe("Light theme");
      toggle.destroy();
    } finally {
      restore();
    }
  });
});
