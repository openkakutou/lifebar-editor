// A PNG file as straight-alpha RGBA, through the browser's canvas.
import type { DecodedPicture } from "../shell/pictures-panel.ts";

export async function decodePicture(file: File): Promise<DecodedPicture> {
  const bitmap = await createImageBitmap(file, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) throw new Error("no 2d canvas");
  context.drawImage(bitmap, 0, 0);
  const data = context.getImageData(0, 0, bitmap.width, bitmap.height);
  return {
    width: bitmap.width,
    height: bitmap.height,
    rgba: new Uint8Array(data.data.buffer),
    url: URL.createObjectURL(file),
  };
}
