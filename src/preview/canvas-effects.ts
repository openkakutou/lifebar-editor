// Copied from lifebar-viewer-web v0.14.0 (src/preview/canvas-effects.ts), see .vibe/decisions/015.
// The canvas side of a tint: a recoloured copy of an image. The arithmetic is
// in `pixel-effects.ts`.
import { type Tint, tintPixels } from "./pixel-effects.ts";

/** A copy of `image` (width x height pixels) with the tint applied, null when no canvas can be made. */
export function tintImage(
  image: CanvasImageSource,
  width: number,
  height: number,
  tint: Tint,
): CanvasImageSource | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) return null;
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, width, height);
  tintPixels(data.data, tint);
  ctx.putImageData(data, 0, 0);
  return canvas;
}
