// Dragging in the preview, mouse, pen or finger (pointer events). It finds the
// element under the pointer when it goes down, starts the host's move once the
// pointer has gone a few pixels (before that it is a click, which selects),
// reports each change of the movement in whole units of the lifebar's space,
// measured from where the pointer went down, and commits on release. Escape or
// the browser taking the pointer away cancels. The click that ends a drag is
// swallowed.
import { unitsFromPixels } from "../editor/reposition.ts";

/** What the host does with a drag of one element. */
export interface DragSession {
  /** The element is `dx`, `dy` whole units from where it was when the drag began. */
  move(dx: number, dy: number): void;
  commit(): void;
  cancel(): void;
}

export interface DragHost {
  /** The index of the element drawn at that point of the page, `null` when none. */
  elementAt(
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
  ): number | null;
  /** Starts moving the element, `null` when it cannot be moved. */
  begin(index: number): DragSession | null;
  /** The width of the lifebar's space, in its units. */
  localWidth(): number;
}

/** A pointer that moves less than this many pixels is clicking, not dragging. */
export const DRAG_THRESHOLD_PX = 4;

interface Press {
  /** The canvas's width when the pointer went down: the canvas itself is replaced at each new picture of the lifebar. */
  width: number;
  x: number;
  y: number;
  index: number | null;
  session: DragSession | null;
  lastDx: number;
  lastDy: number;
  cancelled: boolean;
}

/** Starts listening on `stage`; returns what stops it. */
export function attachPreviewDrag(
  stage: HTMLElement,
  host: DragHost,
): () => void {
  let press: Press | null = null;
  let swallowClick = false;

  function end(): void {
    press = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("keydown", onKey, true);
  }

  function onDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const canvas = target.closest("canvas");
    if (canvas === null) return;
    press = {
      width: canvas.getBoundingClientRect().width,
      x: event.clientX,
      y: event.clientY,
      index: host.elementAt(canvas, event.clientX, event.clientY),
      session: null,
      lastDx: 0,
      lastDy: 0,
      cancelled: false,
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
  }

  function onMove(event: PointerEvent): void {
    if (press === null || press.cancelled) return;
    const pixelsX = event.clientX - press.x;
    const pixelsY = event.clientY - press.y;
    if (press.session === null) {
      if (press.index === null) return;
      if (Math.hypot(pixelsX, pixelsY) < DRAG_THRESHOLD_PX) return;
      const started = host.begin(press.index);
      if (started === null) {
        // Not movable: this press is only a click from here on.
        press.index = null;
        return;
      }
      press.session = started;
    }
    const width = press.width;
    const dx = unitsFromPixels(pixelsX, width, host.localWidth());
    const dy = unitsFromPixels(pixelsY, width, host.localWidth());
    if (dx === press.lastDx && dy === press.lastDy) return;
    press.lastDx = dx;
    press.lastDy = dy;
    press.session.move(dx, dy);
  }

  function onUp(): void {
    if (press === null) return;
    const dragged = press.session !== null || press.cancelled;
    if (press.session !== null) press.session.commit();
    if (dragged) {
      swallowClick = true;
      // No click follows a release outside the canvas: do not keep eating the next one.
      setTimeout(() => {
        swallowClick = false;
      }, 0);
    }
    end();
  }

  function onCancel(): void {
    if (press === null) return;
    if (press.session !== null) press.session.cancel();
    end();
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (press === null || press.session === null) return;
    event.preventDefault();
    event.stopPropagation();
    press.session.cancel();
    press.session = null;
    press.cancelled = true;
  }

  function onClick(event: MouseEvent): void {
    if (!swallowClick) return;
    swallowClick = false;
    event.stopPropagation();
  }

  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("click", onClick, true);
  return () => {
    stage.removeEventListener("pointerdown", onDown);
    stage.removeEventListener("click", onClick, true);
    end();
  };
}
