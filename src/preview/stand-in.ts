// Copied from lifebar-viewer-web v0.14.0 (src/preview/stand-in.ts), see .vibe/decisions/015.
// The portrait drawn in place of a character's own: this repo's own drawing,
// a plain head and shoulders, one colour for each of the eight slots, so a
// lifebar's face frames can be seen with something in them. It is a stand-in
// and the preview says so.

/** The axis of a portrait, at its top left corner as a lifebar's face is laid out. */
export const STAND_IN_AXIS = [0, 0] as const;

/** The size a portrait is meant to show at in the 320 x 240 view, whatever the lifebar's face scale. */
const SHOWN_VIEW_PIXELS = 28;
const SMALLEST = 24;
const LARGEST = 160;

/**
 * The side, in the portrait's own pixels, of the stand-in for a lifebar whose
 * face is drawn at `faceScale`: a lifebar written for big portraits (scale
 * 0.25) shows them small, one written for small portraits (scale 1) shows them
 * as they are, so the stand-in fills the frame the lifebar made for a face
 * and no more.
 */
export function standInSize(faceScale: number): number {
  if (!(faceScale > 0)) return SHOWN_VIEW_PIXELS;
  const size = Math.round(SHOWN_VIEW_PIXELS / faceScale);
  return Math.min(Math.max(size, SMALLEST), LARGEST);
}

const COLOURS = [
  "#4f86c6",
  "#c65a4f",
  "#4fa57d",
  "#c6a24f",
  "#8d63c6",
  "#4fa5a5",
  "#c6607f",
  "#8a8a8a",
];

/**
 * Draws the stand-in of portrait `portrait` (slot sheet, plus 8 for a
 * teammate's) on a canvas of `size` pixels: a head and shoulders cut
 * off at the bottom edge, on a transparent ground as a character's own
 * portrait is, so the lifebar's frame and bars show around it.
 */
export function drawStandIn(
  ctx: CanvasRenderingContext2D,
  portrait: number,
  size: number,
): void {
  const w = size;
  const h = size;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = COLOURS[portrait % COLOURS.length];
  ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
  ctx.lineWidth = Math.max(1, size / 32);
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.36, h * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 1.05, w * 0.42, h * 0.42, 0, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
}
