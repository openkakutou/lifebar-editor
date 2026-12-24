import { beforeAll, describe, expect, it, vi } from "vitest";
import { initAppI18n } from "../i18n/i18n.ts";
import { renderPicturesPanel, zoomOf } from "./pictures-panel.ts";

beforeAll(async () => {
  const instance = await initAppI18n();
  await instance.changeLanguage("en");
});

const png = (name: string) => new File([new Uint8Array(1)], name);
const decode = vi.fn(async (file: File) => ({
  width: 40,
  height: 20,
  rgba: new Uint8Array(40 * 20 * 4),
  url: `blob:${file.name}`,
}));

async function chosen(root: HTMLElement, names: string[]): Promise<void> {
  const button = root.querySelector(
    "wuik-file-button[data-action='picture-files']",
  );
  button?.dispatchEvent(
    new CustomEvent("wuik-files-selected", {
      detail: { files: names.map(png), rejected: [] },
    }),
  );
  await vi.waitFor(() =>
    expect(root.querySelectorAll(".pictures-panel__row").length).toBe(
      names.length,
    ),
  );
}

const pair = (root: HTMLElement, picture: string, action: string) =>
  root.querySelector(
    `[data-picture='${picture}'] wuik-field-pair[data-action='${action}']`,
  ) as HTMLElement;

function setPair(element: HTMLElement, first: string, second: string): void {
  element.setAttribute("first", first);
  element.setAttribute("second", second);
  element.dispatchEvent(
    new CustomEvent("wuik-change", { detail: { first, second } }),
  );
}

describe("the pictures panel", () => {
  it("uses the kit's file button and field pairs, not the browser's bare file input and boxes", () => {
    const root = document.createElement("div");
    renderPicturesPanel(root, {
      existing: [],
      hasSheet: false,
      decode,
      onMake: vi.fn(),
    });
    expect(root.querySelector("input[type='file']")).toBeNull();
    expect(
      root.querySelector("wuik-file-button")?.hasAttribute("multiple"),
    ).toBe(true);
    expect(root.querySelector("wuik-file-button")?.getAttribute("accept")).toBe(
      "image/png",
    );
  });

  it("proposes the groups the sheet does not use and offers nothing to make before a picture is chosen", async () => {
    const root = document.createElement("div");
    renderPicturesPanel(root, {
      existing: [{ group: 1, image: 0 }],
      hasSheet: true,
      decode,
      onMake: vi.fn(),
    });
    const make = root.querySelector(
      "[data-action='make-sheet']",
    ) as HTMLElement;
    expect(make.hasAttribute("disabled")).toBe(true);
    expect(make.textContent).toBe("Add to the sheet");

    await chosen(root, ["bar.png", "face.png"]);

    expect(pair(root, "bar.png", "key").getAttribute("first")).toBe("2");
    expect(pair(root, "face.png", "key").getAttribute("first")).toBe("3");
    expect(make.hasAttribute("disabled")).toBe(false);
  });

  it("sets the axis on the pixel clicked, in the picture's own pixels, and marks that pixel at the picture's zoom", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const onMake = vi.fn();
    renderPicturesPanel(root, {
      existing: [],
      hasSheet: false,
      decode,
      onMake,
    });
    await chosen(root, ["bar.png"]);
    const image = root.querySelector("img") as HTMLImageElement;
    // 40 x 20 is shown at 8 times (320 x 96 allows 8 across and 4 down: 4): the zoom is 4.
    expect(image.style.width).toBe("160px");
    image.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 160, height: 80 }) as DOMRect;
    image.dispatchEvent(new MouseEvent("click", { clientX: 30, clientY: 10 }));

    expect(pair(root, "bar.png", "axis").getAttribute("first")).toBe("7");
    expect(pair(root, "bar.png", "axis").getAttribute("second")).toBe("2");
    const style = (part: string) =>
      root.querySelector<HTMLElement>(`.pictures-panel__axis-${part}`)?.style;
    expect([
      style("pixel")?.left,
      style("pixel")?.top,
      style("pixel")?.width,
    ]).toEqual(["28px", "8px", "4px"]);
    // A line across the picture through the pixel's middle, row and column.
    expect([style("row")?.top, style("row")?.width]).toEqual(["10px", "160px"]);
    expect([style("column")?.left, style("column")?.height]).toEqual([
      "30px",
      "80px",
    ]);
    (root.querySelector("[data-action='make-sheet']") as HTMLElement).click();
    expect(onMake.mock.calls[0][0][0]).toMatchObject({
      name: "bar.png",
      group: 1,
      image: 0,
      axis: [7, 2],
    });
    root.remove();
  });

  it("tells a group and image already taken and keeps the sheet from being made", async () => {
    const root = document.createElement("div");
    renderPicturesPanel(root, {
      existing: [],
      hasSheet: false,
      decode,
      onMake: vi.fn(),
    });
    await chosen(root, ["a.png", "b.png"]);

    setPair(pair(root, "b.png", "key"), "1", "0");

    expect(root.querySelector("[role='status']")?.textContent).toBe(
      "Group and image already taken: 1,0",
    );
    expect(
      (
        root.querySelector("[data-action='make-sheet']") as HTMLElement
      ).hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("zoomOf", () => {
  it("shows a small picture larger by a whole number so its pixels can be told apart", () => {
    expect(zoomOf(102, 12)).toBe(3);
    expect(zoomOf(32, 32)).toBe(3);
    expect(zoomOf(4, 4)).toBe(8);
    expect(zoomOf(1000, 800)).toBe(1);
  });
});
