import { describe, expect, it, vi } from "vitest";
import { drawFontSample, drawTrueTypeSample } from "./font-sample.ts";

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
}

describe("drawFontSample", () => {
  it("is false and leaves the canvas alone when the library cannot lay the text out", () => {
    const canvas = document.createElement("canvas");

    const drawn = drawFontSample(canvas, 1, 9, 0, "x", {
      sample: () => ({ ok: false, error: "no font" }),
      glyph: () => ({ ok: false, error: "no glyph" }),
    });

    expect(drawn).toBe(false);
    expect(canvas.width).toBe(300);
  });

  it("sizes the canvas to the sample and asks for the pixels of each glyph in its bank", () => {
    const canvas = document.createElement("canvas");
    const glyph = vi.fn(() => ({ ok: false as const, error: "none" }));
    const context = { clearRect: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );

    drawFontSample(canvas, 1, 2, 3, "ab", {
      sample: () => ({
        ok: true,
        glyphs: [
          { r: 97, x: 0, y: 0 },
          { r: 98, x: 10, y: 0 },
        ],
        width: 19,
        height: 13,
      }),
      glyph,
    });

    expect(glyph.mock.calls).toEqual([
      [1, 2, 3, 97],
      [1, 2, 3, 98],
    ]);
    expect(canvas.width).toBe(19);
    expect(canvas.height).toBe(13);
    vi.restoreAllMocks();
  });
});

describe("drawTrueTypeSample", () => {
  it("is false without a file", () => {
    const canvas = document.createElement("canvas");

    expect(
      drawTrueTypeSample(canvas, null, "x", {
        load: async () => "f",
        paint: vi.fn(),
      }),
    ).toBe(false);
  });

  it("paints the text in the family the browser loaded the file under", async () => {
    const canvas = document.createElement("canvas");
    const paint = vi.fn();

    expect(
      drawTrueTypeSample(canvas, new Uint8Array([1]), "Kung Fu", {
        load: async () => "fam",
        paint,
      }),
    ).toBe(true);
    await settle();

    expect(paint).toHaveBeenCalledExactlyOnceWith(canvas, "fam", "Kung Fu");
    expect(canvas.hidden).toBe(false);
  });

  it("hides the canvas when the browser cannot read the file", async () => {
    const canvas = document.createElement("canvas");
    const paint = vi.fn();

    drawTrueTypeSample(canvas, new Uint8Array([1]), "x", {
      load: async () => null,
      paint,
    });
    await settle();

    expect(paint).not.toHaveBeenCalled();
    expect(canvas.hidden).toBe(true);
  });
});
