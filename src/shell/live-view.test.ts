import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LifebarDocument } from "../lifebar/document.ts";
import type {
  LifebarWriteResult,
  OpenViewResult,
} from "../wasm/lifebar-bridge.ts";
import { createLiveView } from "./live-view.ts";

const info = {
  sheet: "fight.sff",
  calls: false,
  mugenVersion: "",
  ikemenVersion: "",
  finishCallDelay: 10,
  problems: [],
};

function setup(overrides: { delayMs?: number } = {}) {
  const document: LifebarDocument = { sections: [] };
  const closed: number[] = [];
  const shown: number[] = [];
  const problems: (string | null)[] = [];
  let nextHandle = 1;
  const written: string[] = [];
  const files = {
    "fight.def": new Uint8Array([1]),
    "fight.sff": new Uint8Array([9]),
  };
  const openedWith: Record<string, Uint8Array>[] = [];

  const live = createLiveView({
    defPath: "fight.def",
    files,
    source: new Uint8Array([1]),
    getDocument: () => document,
    delayMs: overrides.delayMs ?? 100,
    write: async (): Promise<LifebarWriteResult> => {
      written.push("write");
      return { ok: true, bytes: new Uint8Array([2, written.length]) };
    },
    open: async (_defPath, given): Promise<OpenViewResult> => {
      openedWith.push(given);
      const handle = nextHandle;
      nextHandle += 1;
      return { ok: true, view: handle, info };
    },
    close: (view) => {
      closed.push(view);
    },
    onOpened: (view) => {
      shown.push(view);
    },
    onProblem: (message) => {
      problems.push(message);
    },
  });
  return { live, closed, shown, problems, written, files, openedWith };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createLiveView", () => {
  it("opens the lifebar as it is written once the delay has passed, not before", async () => {
    const { live, shown, openedWith } = setup();

    live.refresh();
    await vi.advanceTimersByTimeAsync(99);
    expect(shown).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(shown).toHaveLength(1);
    expect(Array.from(openedWith[0]["fight.def"])).toEqual([2, 1]);
    expect(Array.from(openedWith[0]["fight.sff"])).toEqual([9]);
  });

  it("opens once for a burst of edits, from the last one", async () => {
    const { live, shown, written } = setup();

    live.refresh();
    await vi.advanceTimersByTimeAsync(50);
    live.refresh();
    await vi.advanceTimersByTimeAsync(50);
    live.refresh();
    await vi.advanceTimersByTimeAsync(100);

    expect(written).toHaveLength(1);
    expect(shown).toHaveLength(1);
  });

  it("opens in the same tick when the delay is zero", async () => {
    const { live, shown } = setup({ delayMs: 0 });

    live.refresh();
    await vi.advanceTimersByTimeAsync(0);

    expect(shown).toHaveLength(1);
  });

  it("forgets a lifebar it opened for an edit that a newer edit replaced while it was opening", async () => {
    const releases: (() => void)[] = [];
    const shown: number[] = [];
    const closed: number[] = [];
    let handle = 0;
    const live = createLiveView({
      defPath: "fight.def",
      files: {},
      source: new Uint8Array(),
      getDocument: () => ({ sections: [] }),
      delayMs: 0,
      write: async () => ({ ok: true, bytes: new Uint8Array() }),
      open: (): Promise<OpenViewResult> =>
        new Promise((resolve) => {
          handle += 1;
          const mine = handle;
          releases.push(() => resolve({ ok: true, view: mine, info }));
        }),
      close: (view) => {
        closed.push(view);
      },
      onOpened: (view) => {
        shown.push(view);
      },
      onProblem: () => {},
    });

    live.refresh();
    await vi.advanceTimersByTimeAsync(0);
    live.refresh();
    await vi.advanceTimersByTimeAsync(0);
    expect(releases).toHaveLength(2);

    releases[0]();
    await vi.advanceTimersByTimeAsync(0);
    releases[1]();
    await vi.advanceTimersByTimeAsync(0);

    expect(closed).toEqual([1]);
    expect(shown).toEqual([2]);
  });

  it("keeps showing the last good lifebar and reports the reason when the library refuses the edit", async () => {
    const document: LifebarDocument = { sections: [] };
    const shown: number[] = [];
    const problems: (string | null)[] = [];
    let accept = true;
    const live = createLiveView({
      defPath: "fight.def",
      files: { "fight.def": new Uint8Array() },
      source: new Uint8Array(),
      getDocument: () => document,
      delayMs: 0,
      write: async (): Promise<LifebarWriteResult> => {
        if (accept) return { ok: true, bytes: new Uint8Array([1]) };
        return { ok: false, error: "a value holds a line break" };
      },
      open: async (): Promise<OpenViewResult> => ({ ok: true, view: 1, info }),
      close: () => {},
      onOpened: (view) => {
        shown.push(view);
      },
      onProblem: (message) => {
        problems.push(message);
      },
    });

    live.refresh();
    await vi.advanceTimersByTimeAsync(0);
    accept = false;
    live.refresh();
    await vi.advanceTimersByTimeAsync(0);
    accept = true;
    live.refresh();
    await vi.advanceTimersByTimeAsync(0);

    expect(shown).toEqual([1, 1]);
    expect(problems).toEqual([null, "a value holds a line break", null]);
  });

  it("reports the library's error when it cannot open the edited lifebar", async () => {
    const problems: (string | null)[] = [];
    const live = createLiveView({
      defPath: "fight.def",
      files: {},
      source: new Uint8Array(),
      getDocument: () => ({ sections: [] }),
      delayMs: 0,
      write: async () => ({ ok: true, bytes: new Uint8Array() }),
      open: async () => ({ ok: false, error: "no sheet" }),
      close: () => {},
      onOpened: () => {},
      onProblem: (message) => {
        problems.push(message);
      },
    });

    live.refresh();
    await vi.advanceTimersByTimeAsync(0);

    expect(problems).toEqual(["no sheet"]);
  });

  it("does nothing once stopped, even for an edit already waiting", async () => {
    const { live, shown, written } = setup();

    live.refresh();
    live.stop();
    await vi.advanceTimersByTimeAsync(500);

    expect(written).toEqual([]);
    expect(shown).toEqual([]);
  });

  it("reports a module that cannot be brought up instead of rejecting", async () => {
    const problems: (string | null)[] = [];
    const live = createLiveView({
      defPath: "fight.def",
      files: {},
      source: new Uint8Array(),
      getDocument: () => ({ sections: [] }),
      delayMs: 0,
      write: async () => {
        throw new Error("could not fetch lifebar.wasm");
      },
      open: async () => ({ ok: false, error: "unused" }),
      close: () => {},
      onOpened: () => {},
      onProblem: (message) => {
        problems.push(message);
      },
    });

    live.refresh();
    await vi.advanceTimersByTimeAsync(0);

    expect(problems).toEqual(["could not fetch lifebar.wasm"]);
  });

  describe("follow", () => {
    function controlled() {
      const releases: (() => void)[] = [];
      const shown: number[] = [];
      const closed: number[] = [];
      const written: number[] = [];
      let handle = 0;
      const live = createLiveView({
        defPath: "fight.def",
        files: {},
        source: new Uint8Array(),
        getDocument: () => ({ sections: [] }),
        delayMs: 150,
        write: async () => {
          written.push(written.length + 1);
          return { ok: true, bytes: new Uint8Array() };
        },
        open: (): Promise<OpenViewResult> =>
          new Promise((resolve) => {
            handle += 1;
            const mine = handle;
            releases.push(() => resolve({ ok: true, view: mine, info }));
          }),
        close: (view) => {
          closed.push(view);
        },
        onOpened: (view) => {
          shown.push(view);
        },
        onProblem: () => {},
      });
      return { live, releases, shown, closed, written };
    }

    it("shows the lifebar at once, without the delay of a refresh", async () => {
      const { live, releases, shown } = controlled();

      live.follow();
      await vi.advanceTimersByTimeAsync(0);
      releases[0]();
      await vi.advanceTimersByTimeAsync(0);

      expect(shown).toEqual([1]);
    });

    it("keeps showing each lifebar that finishes opening while moves keep coming, then the last one once", async () => {
      const { live, releases, shown, closed, written } = controlled();

      live.follow();
      await vi.advanceTimersByTimeAsync(0);
      live.follow();
      live.follow();
      live.follow();
      await vi.advanceTimersByTimeAsync(0);
      // One opening at a time: the three moves in the meantime make one more.
      expect(written).toHaveLength(1);

      releases[0]();
      await vi.advanceTimersByTimeAsync(0);
      expect(shown).toEqual([1]);
      expect(written).toHaveLength(2);

      releases[1]();
      await vi.advanceTimersByTimeAsync(0);
      expect(shown).toEqual([1, 2]);
      expect(closed).toEqual([]);
      expect(written).toHaveLength(2);
    });

    it("shows nothing once stopped", async () => {
      const { live, releases, shown, closed } = controlled();

      live.follow();
      await vi.advanceTimersByTimeAsync(0);
      live.stop();
      releases[0]();
      await vi.advanceTimersByTimeAsync(0);

      expect(shown).toEqual([]);
      expect(closed).toEqual([1]);
    });
  });
});
