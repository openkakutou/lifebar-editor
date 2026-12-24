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

export interface TrueTypeDeps {
  /** Loads the font file under a family name, `null` when the browser cannot read it. */
  load(bytes: Uint8Array): Promise<string | null>;
  /** Paints `text` on the canvas in that family. */
  paint(canvas: HTMLCanvasElement, family: string, text: string): void;
}

const families = new WeakMap<Uint8Array, Promise<string | null>>();
let familyCount = 0;

const browserDeps: TrueTypeDeps = {
  load(bytes) {
    const known = families.get(bytes);
    if (known !== undefined) return known;
    familyCount += 1;
    const family = `lifebar-editor-ttf-${familyCount}`;
    const loading = new FontFace(family, bytes.slice().buffer)
      .load()
      .then((face) => {
        document.fonts.add(face);
        return family;
      })
      .catch(() => null);
    families.set(bytes, loading);
    return loading;
  },
  paint(canvas, family, text) {
    const size = 28;
    const context = canvas.getContext("2d");
    if (context === null) return;
    context.font = `${size}px "${family}"`;
    canvas.width = Math.max(1, Math.ceil(context.measureText(text).width));
    canvas.height = Math.ceil(size * 1.3);
    context.font = `${size}px "${family}"`;
    context.fillStyle = "#ffffff";
    context.textBaseline = "top";
    context.fillText(text, 0, 0);
  },
};

/**
 * A sample of a TrueType font drawn by the browser from the font's own file:
 * not the game's drawing, which the library does not do. Answers `false` at
 * once when there is no file; otherwise the canvas is painted when the file has
 * loaded, and hidden if the browser cannot read it.
 */
export function drawTrueTypeSample(
  canvas: HTMLCanvasElement,
  bytes: Uint8Array | null,
  text: string,
  deps: TrueTypeDeps = browserDeps,
): boolean {
  if (bytes === null) return false;
  void deps.load(bytes).then((family) => {
    if (family === null) {
      canvas.hidden = true;
      return;
    }
    deps.paint(canvas, family, text);
  });
  return true;
}
