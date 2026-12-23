// Keeps the preview showing the lifebar as it is being edited: after an edit,
// the document is written over the file's own bytes (what a save would give),
// the lifebar is opened again in the library with that text in place of the
// file's, and the page is handed the new view. A burst of edits opens once
// (after `delayMs` without a new one); a lifebar that opened for an edit a
// newer one replaced meanwhile is closed unseen. The last good view stays
// shown when the library refuses an edit or cannot open the result.
import type { LifebarDocument } from "../lifebar/document.ts";
import type {
  LifebarWriteResult,
  OpenViewResult,
  ViewInfo,
} from "../wasm/lifebar-bridge.ts";

export interface LiveViewOptions {
  /** The lifebar file's path among `files`. */
  defPath: string;
  /** Every file the library may read, bytes by path; the lifebar file in it is replaced at each opening. */
  files: Record<string, Uint8Array>;
  /** The lifebar file's original bytes, which the edits are written over. */
  source: Uint8Array;
  getDocument(): LifebarDocument;
  /** How long to wait after an edit for another before opening. */
  delayMs: number;
  write(
    source: Uint8Array,
    document: LifebarDocument,
  ): Promise<LifebarWriteResult>;
  open(
    defPath: string,
    files: Record<string, Uint8Array>,
  ): Promise<OpenViewResult>;
  close(view: number): void;
  /** A lifebar opened: its handle and what the library says of it. */
  onOpened(view: number, info: ViewInfo): void;
  /** Why the edited lifebar is not shown, `null` once it is. */
  onProblem(message: string | null): void;
}

export interface LiveView {
  /** The document was edited: show it again soon. */
  refresh(): void;
  /**
   * The document is changing continuously (a drag): show it without the delay,
   * one opening at a time, the moves that come meanwhile making one more
   * opening of the latest. Every lifebar that finishes opening is shown.
   */
  follow(): void;
  /** Stops for good: a waiting or running refresh shows nothing. */
  stop(): void;
}

export function createLiveView(options: LiveViewOptions): LiveView {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = 0;
  let stopped = false;
  let following = false;
  let followAgain = false;

  async function run(token: number): Promise<void> {
    const written = await options.write(options.source, options.getDocument());
    if (stopped || token !== latest) return;
    if (!written.ok) {
      options.onProblem(written.error);
      return;
    }
    const files = { ...options.files, [options.defPath]: written.bytes };
    const opened = await options.open(options.defPath, files);
    if (stopped || token !== latest) {
      if (opened.ok) options.close(opened.view);
      return;
    }
    if (!opened.ok) {
      options.onProblem(opened.error);
      return;
    }
    options.onProblem(null);
    options.onOpened(opened.view, opened.info);
  }

  function report(token: number, err: unknown): void {
    if (stopped || token !== latest) return;
    if (err instanceof Error) {
      options.onProblem(err.message);
      return;
    }
    options.onProblem(String(err));
  }

  function startFollowing(): void {
    latest += 1;
    const token = latest;
    following = true;
    run(token)
      .catch((err: unknown) => report(token, err))
      .finally(() => {
        following = false;
        if (!followAgain) return;
        followAgain = false;
        if (!stopped) startFollowing();
      });
  }

  return {
    follow() {
      if (stopped) return;
      clearTimeout(timer);
      if (following) {
        followAgain = true;
        return;
      }
      startFollowing();
    },
    refresh() {
      if (stopped) return;
      latest += 1;
      const token = latest;
      clearTimeout(timer);
      timer = setTimeout(() => {
        run(token).catch((err: unknown) => report(token, err));
      }, options.delayMs);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
