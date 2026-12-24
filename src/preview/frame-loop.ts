// Copied from lifebar-viewer-web v0.14.0 (src/preview/frame-loop.ts), see .vibe/decisions/015.
// When the preview draws: not on a timer of its own but only while something
// changes or an animation runs. A frame composes the list at the 60 Hz tick of
// the clock and says whether the picture changed; once it has stayed the same
// for `idleTicks` the loop stops until a control wakes it, and it never runs
// while the preview is hidden.

/** A tick is 1/60 s, the rate the lifebar's animations and meters count in. */
const TICKS_PER_SECOND = 60;

/** Three seconds of the same picture: longer than a pause inside a lifebar's animations. */
const DEFAULT_IDLE_TICKS = 180;

export interface FrameLoopOptions {
  /** Milliseconds, like `performance.now`. */
  now(): number;
  requestFrame(callback: () => void): number;
  cancelFrame(handle: number): void;
  /** Composes and paints the frame at `tick`; says whether the picture changed. */
  step(tick: number): "changed" | "same";
  idleTicks?: number;
  /** The tick the clock reads when the loop is made (0 by default): a lifebar shown again carries on the clock of the one it replaces. */
  startTick?: number;
}

export interface FrameLoop {
  /** Something changed: draw it and keep going until the picture rests. */
  wake(): void;
  setVisible(visible: boolean): void;
  /** The tick of the clock now: what a call started now counts from. */
  tick(): number;
  destroy(): void;
}

export function createFrameLoop(options: FrameLoopOptions): FrameLoop {
  const idleTicks = options.idleTicks ?? DEFAULT_IDLE_TICKS;
  const origin = options.now();
  const startTick = options.startTick ?? 0;
  let handle: number | null = null;
  let visible = true;
  let destroyed = false;
  let lastChangeTick = 0;

  function currentTick(): number {
    return (
      startTick +
      Math.floor(((options.now() - origin) * TICKS_PER_SECOND) / 1000)
    );
  }

  function schedule(): void {
    if (handle !== null || !visible || destroyed) return;
    handle = options.requestFrame(frame);
  }

  function frame(): void {
    handle = null;
    const tick = currentTick();
    if (options.step(tick) === "changed") lastChangeTick = tick;
    if (tick - lastChangeTick < idleTicks) schedule();
  }

  return {
    tick: currentTick,
    wake() {
      lastChangeTick = currentTick();
      schedule();
    },
    setVisible(next) {
      visible = next;
      if (!next && handle !== null) {
        options.cancelFrame(handle);
        handle = null;
      }
      if (next) {
        lastChangeTick = currentTick();
        schedule();
      }
    },
    destroy() {
      destroyed = true;
      if (handle !== null) options.cancelFrame(handle);
      handle = null;
    },
  };
}

/** How the canvas sits in the room there is. */
export interface CanvasFit {
  /** Whole pixels of canvas for each pixel of the 320 x 240 view. */
  scale: number;
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
}

const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 240;

/**
 * The biggest 4:3 box in `roomWidth` x `roomHeight` CSS pixels, and a canvas
 * of a whole scale of the view nearest to it in device pixels, so what the
 * painter draws is sharp and the browser only stretches it by a few percent.
 */
export function canvasFit(
  roomWidth: number,
  roomHeight: number,
  pixelRatio: number,
): CanvasFit {
  const cssWidth = Math.floor(
    Math.min(roomWidth, (roomHeight * VIEW_WIDTH) / VIEW_HEIGHT),
  );
  const cssHeight = Math.floor((cssWidth * VIEW_HEIGHT) / VIEW_WIDTH);
  const scale = Math.max(1, Math.round((cssWidth * pixelRatio) / VIEW_WIDTH));
  return {
    scale,
    width: VIEW_WIDTH * scale,
    height: VIEW_HEIGHT * scale,
    cssWidth,
    cssHeight,
  };
}
