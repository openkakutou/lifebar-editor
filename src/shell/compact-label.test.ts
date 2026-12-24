import { describe, expect, it } from "vitest";
import { COMPACT_QUERY, setCompactLabel } from "./compact-label.ts";

function button(): HTMLElement {
  return document.createElement("wuik-button");
}

describe("COMPACT_QUERY", () => {
  it("is a window as narrow as a phone, 40 rem as in character-editor", () => {
    expect(COMPACT_QUERY).toBe("(max-width: 40rem)");
  });
});

describe("setCompactLabel", () => {
  it("shows the full name when there is room, with no label of its own", () => {
    const element = button();
    element.setAttribute("aria-label", "left over");

    setCompactLabel(
      element,
      { full: "Open another lifebar…", short: "Open" },
      false,
    );

    expect(element.textContent).toBe("Open another lifebar…");
    expect(element.hasAttribute("aria-label")).toBe(false);
  });

  it("shows the short name when it is compact, and keeps the full name for assistive technology", () => {
    const element = button();

    setCompactLabel(
      element,
      { full: "Open another lifebar…", short: "Open" },
      true,
    );

    expect(element.textContent).toBe("Open");
    expect(element.getAttribute("aria-label")).toBe("Open another lifebar…");
  });

  it("makes a button of one glyph an icon button, only while it is compact", () => {
    const element = button();

    setCompactLabel(element, { full: "Undo", short: "↶", icon: true }, true);
    expect(element.hasAttribute("icon")).toBe(true);

    setCompactLabel(element, { full: "Undo", short: "↶", icon: true }, false);
    expect(element.hasAttribute("icon")).toBe(false);
    expect(element.textContent).toBe("Undo");
  });
});
