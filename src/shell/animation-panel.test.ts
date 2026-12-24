import { beforeAll, describe, expect, it, vi } from "vitest";
import { initAppI18n } from "../i18n/i18n.ts";
import { renderAnimationPanel } from "./animation-panel.ts";

beforeAll(async () => {
  const instance = await initAppI18n();
  await instance.changeLanguage("en");
});

const sprites = [
  { group: 1, image: 0 },
  { group: 2, image: 0 },
];

describe("the animation panel", () => {
  it("starts with one frame on the first sprite, and makes the action with the frames as set", () => {
    const root = document.createElement("div");
    const onMake = vi.fn();
    renderAnimationPanel(root, { number: 9, sprites, onMake });
    expect(root.querySelectorAll("[data-frame]")).toHaveLength(1);

    root.querySelector<HTMLElement>("[data-action='add-frame']")?.click();
    const second = root.querySelector("[data-frame='1']");
    second
      ?.querySelector("[data-action='frame-sprite']")
      ?.dispatchEvent(
        new CustomEvent("wuik-change", { detail: { value: "2,0" } }),
      );
    second
      ?.querySelector("[data-action='frame-ticks']")
      ?.dispatchEvent(
        new CustomEvent("wuik-change", { detail: { value: "-1" } }),
      );
    root.querySelector<HTMLElement>("[data-action='make-action']")?.click();

    expect(onMake).toHaveBeenCalledWith([
      { group: 1, image: 0, time: 4 },
      { group: 2, image: 0, time: -1 },
    ]);
  });

  it("takes a frame out, and cannot make an action of none", () => {
    const root = document.createElement("div");
    renderAnimationPanel(root, { number: 9, sprites, onMake: vi.fn() });
    root.querySelector<HTMLElement>("[data-action='remove-frame']")?.click();

    expect(root.querySelectorAll("[data-frame]")).toHaveLength(0);
    expect(
      root
        .querySelector("[data-action='make-action']")
        ?.hasAttribute("disabled"),
    ).toBe(true);
  });

  it("names the action it makes", () => {
    const root = document.createElement("div");
    renderAnimationPanel(root, { number: 31, sprites, onMake: vi.fn() });
    expect(root.querySelector("[data-action='make-action']")?.textContent).toBe(
      "Make action 31",
    );
  });
});
