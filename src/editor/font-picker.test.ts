import "@openkakutou/web-ui-kit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFontPicker } from "./font-picker.ts";

const data = () => ({
  document: {
    sections: [
      {
        name: "Files",
        line: 1,
        entries: [
          { key: "font1", value: "font/a.fnt", line: 2 },
          { key: "font2", value: "font/b.fnt", line: 3 },
        ],
      },
    ],
  },
  problems: [],
  drawn: [],
  drawSample: () => true,
  folderFonts: [],
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("createFontPicker", () => {
  it("opens a dialog of the lifebar's fonts, named for the key, the current one marked", () => {
    const picker = createFontPicker({ data });

    picker.open({ key: "p1.name.font", current: 2, onPick: () => {} });

    const dialog = document.querySelector(".font-picker-dialog");
    expect(dialog?.hasAttribute("open")).toBe(true);
    expect(dialog?.querySelector("[slot=heading]")?.textContent).toBe(
      "Choose a font for p1.name.font",
    );
    expect(
      dialog
        ?.querySelector(".fonts-panel__font[data-current]")
        ?.getAttribute("data-font"),
    ).toBe("2");
    expect(dialog?.querySelector(".fonts-panel__add")).toBeNull();
  });

  it("hands over the font chosen and closes", () => {
    const onPick = vi.fn();
    const picker = createFontPicker({ data });
    picker.open({ key: "p1.name.font", current: null, onPick });

    document
      .querySelector<HTMLElement>(
        ".fonts-panel__font[data-font='1'] wuik-button[data-action='use-font']",
      )
      ?.click();

    expect(onPick).toHaveBeenCalledExactlyOnceWith(1);
    expect(
      document.querySelector(".font-picker-dialog")?.hasAttribute("open"),
    ).toBe(false);
  });

  it("opens nothing while no lifebar is open", () => {
    createFontPicker({ data: () => null }).open({
      key: "k",
      current: null,
      onPick: () => {},
    });

    expect(
      document.querySelector(".font-picker-dialog")?.hasAttribute("open"),
    ).toBe(false);
  });
});
