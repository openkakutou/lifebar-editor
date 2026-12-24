import { beforeAll, describe, expect, it, vi } from "vitest";
import { initAppI18n } from "../i18n/i18n.ts";
import { renderPicturesPanel } from "./pictures-panel.ts";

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
  const input = root.querySelector(
    "input[data-action='picture-files']",
  ) as HTMLInputElement;
  Object.defineProperty(input, "files", {
    value: names.map(png),
    configurable: true,
  });
  input.dispatchEvent(new Event("change"));
  await vi.waitFor(() =>
    expect(root.querySelectorAll(".pictures-panel__row").length).toBe(
      names.length,
    ),
  );
}

const field = (root: HTMLElement, picture: string, action: string) =>
  root.querySelector(
    `[data-picture='${picture}'] input[data-action='${action}']`,
  ) as HTMLInputElement;

describe("the pictures panel", () => {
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

    expect(field(root, "bar.png", "group").value).toBe("2");
    expect(field(root, "face.png", "group").value).toBe("3");
    expect(make.hasAttribute("disabled")).toBe(false);
  });

  it("sets the axis where the picture is clicked, in the picture's own pixels", async () => {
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
    // The picture is shown at twice its size: a click at 30,10 is its pixel 15,5.
    image.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 80, height: 40 }) as DOMRect;
    image.dispatchEvent(new MouseEvent("click", { clientX: 30, clientY: 10 }));

    expect(field(root, "bar.png", "axis-x").value).toBe("15");
    expect(field(root, "bar.png", "axis-y").value).toBe("5");
    (root.querySelector("[data-action='make-sheet']") as HTMLElement).click();
    expect(onMake.mock.calls[0][0][0]).toMatchObject({
      name: "bar.png",
      group: 1,
      image: 0,
      axis: [15, 5],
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

    const second = field(root, "b.png", "group");
    second.value = "1";
    second.dispatchEvent(new Event("input"));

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
