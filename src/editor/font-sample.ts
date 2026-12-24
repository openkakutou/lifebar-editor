// A sample of a text drawn with the lifebar's own glyphs: the library lays the
// text out (`viewSample`, as the lifebar prints one) and gives each glyph's
// pixels (`viewGlyph`); this paints them on a canvas, nearest-neighbour so a
// 9 x 13 pixel font stays crisp.
import {
  type SampleViewTextResult,
  type SpritePixelResult,
  readViewGlyph,
  sampleViewText,
} from "../wasm/lifebar-bridge.ts";

export interface FontSampleDeps {
  sample(
    view: number,
    font: number,
    bank: number,
    text: string,
  ): SampleViewTextResult;
  glyph(
    view: number,
    font: number,
    bank: number,
    codepoint: number,
  ): SpritePixelResult;
}

const defaultDeps: FontSampleDeps = {
  sample: sampleViewText,
  glyph: readViewGlyph,
};

/** Whether the sample was drawn; `false` (the canvas left empty) when the library cannot lay the text out. */
export function drawFontSample(
  canvas: HTMLCanvasElement,
  view: number,
  font: number,
  bank: number,
  text: string,
  deps: FontSampleDeps = defaultDeps,
): boolean {
  const laid = deps.sample(view, font, bank, text);
  if (!laid.ok) return false;
  canvas.width = Math.max(1, laid.width);
  canvas.height = Math.max(1, laid.height);
  const context = canvas.getContext("2d");
  if (context === null) return false;
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (const placed of laid.glyphs) {
    const glyph = deps.glyph(view, font, bank, placed.r);
    if (!glyph.ok) continue;
    const pixels = new Uint8ClampedArray(glyph.pixels);
    const image = new ImageData(pixels, glyph.width, glyph.height);
    const piece = document.createElement("canvas");
    piece.width = glyph.width;
    piece.height = glyph.height;
    piece.getContext("2d")?.putImageData(image, 0, 0);
    context.drawImage(piece, Math.round(placed.x), Math.round(placed.y));
  }
  return true;
}
