import { beforeEach, describe, expect, it } from "vitest";
import {
  resetLifebarBridgeForTests,
  writeLifebarDefinition,
} from "../wasm/lifebar-bridge.ts";
import { lifebarWasmTestOptions } from "../wasm/lifebar-wasm-test-options.ts";
import {
  LIFEBAR_TEMPLATES,
  createBlankLifebar,
} from "./new-lifebar-defaults.ts";

beforeEach(() => {
  resetLifebarBridgeForTests();
});

describe("createBlankLifebar", () => {
  it("starts with no sections at all", () => {
    expect(createBlankLifebar()).toEqual({ sections: [] });
  });

  it("returns a fresh, independently-mutable document every call", () => {
    const a = createBlankLifebar();
    const b = createBlankLifebar();

    a.sections.push({ name: "Life Bar 0", entries: [], line: 1 });

    expect(b.sections).toEqual([]);
  });
});

describe("LIFEBAR_TEMPLATES", () => {
  it("offers at least one starter template", () => {
    expect(LIFEBAR_TEMPLATES.length).toBeGreaterThan(0);
  });

  it("each template has a unique id and a human-readable label", () => {
    const ids = LIFEBAR_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const template of LIFEBAR_TEMPLATES) {
      expect(template.label.length).toBeGreaterThan(0);
    }
  });

  it("builds a document with at least one section", () => {
    for (const template of LIFEBAR_TEMPLATES) {
      expect(template.build().sections.length).toBeGreaterThan(0);
    }
  });

  it("writes no sprite reference, never a fabricated group/image pair, nor an empty one that blocks the first save", () => {
    for (const template of LIFEBAR_TEMPLATES) {
      for (const section of template.build().sections) {
        for (const entry of section.entries) {
          expect(entry.key.toLowerCase().endsWith(".spr")).toBe(false);
        }
      }
    }
  });

  it("holds the sections Ikemen GO needs to start a match: the life bars, faces and names of the single, simul and turns modes, the time, the combos, the round and the win icons", () => {
    // Ikemen GO crashes when a match starts without [Simul Lifebar] and [Turns Lifebar]
    // (the loader fills in the other team modes, not these two), and without [WinIcon].
    for (const template of LIFEBAR_TEMPLATES) {
      expect(template.build().sections.map((s) => s.name)).toEqual([
        "Info",
        "Files",
        "Lifebar",
        "Simul Lifebar",
        "Turns Lifebar",
        "Powerbar",
        "Face",
        "Simul Face",
        "Turns Face",
        "Name",
        "Simul Name",
        "Turns Name",
        "Time",
        "Combo",
        "Round",
        "WinIcon",
      ]);
    }
  });

  it("build() returns a fresh, independently-mutable document every call", () => {
    const template = LIFEBAR_TEMPLATES[0];
    const a = template.build();
    const b = template.build();

    a.sections[0].entries.push({ key: "extra", value: "x", line: 99 });

    expect(b.sections[0].entries).not.toEqual(a.sections[0].entries);
  });

  it("marks every section and entry as new (line 0), so the library adds them to a new file", () => {
    for (const template of LIFEBAR_TEMPLATES) {
      for (const section of template.build().sections) {
        expect(section.line).toBe(0);
        for (const entry of section.entries) {
          expect(entry.line).toBe(0);
        }
      }
    }
  });

  it("saves through the library, from an empty source, as the expected file text", async () => {
    const template = LIFEBAR_TEMPLATES[0];

    const written = await writeLifebarDefinition(
      new Uint8Array(),
      template.build(),
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    expect(new TextDecoder().decode(written.bytes)).toBe(
      [
        "[Info]",
        "localcoord = 320, 240",
        "",
        "[Files]",
        "sff = fight.sff",
        "font1 = font/default-3x5-bold.def",
        "",
        "[Lifebar]",
        "p1.pos = 12, 10",
        "p1.range.x = 0, 100",
        "p2.pos = 308, 10",
        "p2.range.x = 0, -100",
        "",
        "[Simul Lifebar]",
        "p1.pos = 12, 10",
        "p1.range.x = 0, 100",
        "p2.pos = 308, 10",
        "p2.range.x = 0, -100",
        "",
        "[Turns Lifebar]",
        "p1.pos = 12, 10",
        "p1.range.x = 0, 100",
        "p2.pos = 308, 10",
        "p2.range.x = 0, -100",
        "",
        "[Powerbar]",
        "p1.pos = 12, 30",
        "p1.range.x = 0, 100",
        "p2.pos = 308, 30",
        "p2.range.x = 0, -100",
        "",
        "[Face]",
        "p1.pos = 6, 6",
        "p2.pos = 314, 6",
        "",
        "[Simul Face]",
        "p1.pos = 6, 6",
        "p2.pos = 314, 6",
        "",
        "[Turns Face]",
        "p1.pos = 6, 6",
        "p2.pos = 314, 6",
        "",
        "[Name]",
        "p1.pos = 40, 8",
        "p1.name.font = 1, 0, 1",
        "p2.pos = 280, 8",
        "p2.name.font = 1, 0, -1",
        "",
        "[Simul Name]",
        "p1.pos = 40, 8",
        "p1.name.font = 1, 0, 1",
        "p2.pos = 280, 8",
        "p2.name.font = 1, 0, -1",
        "",
        "[Turns Name]",
        "p1.pos = 40, 8",
        "p1.name.font = 1, 0, 1",
        "p2.pos = 280, 8",
        "p2.name.font = 1, 0, -1",
        "",
        "[Time]",
        "pos = 160, 12",
        "framespercount = 60",
        "counter.font = 1, 0, 0",
        "",
        "[Combo]",
        "team1.pos = 10, 70",
        "team1.counter.font = 1, 0, 1",
        "team1.text.font = 1, 0, 1",
        "team1.text.text = hits",
        "team2.pos = 310, 70",
        "team2.counter.font = 1, 0, -1",
        "team2.text.font = 1, 0, -1",
        "team2.text.text = hits",
        "",
        "[Round]",
        "pos = 160, 100",
        "round.default.font = 1, 0, 0",
        "round.default.text = Round %i",
        "round.default.scale = 3, 3",
        "round.default.displaytime = 40",
        "fight.time = 45",
        "fight.font = 1, 0, 0",
        "fight.text = FIGHT!",
        "fight.scale = 4, 4",
        "fight.displaytime = 40",
        "ko.font = 1, 0, 0",
        "ko.text = KO",
        "ko.scale = 4, 4",
        "ko.displaytime = 60",
        "win.time = 60",
        "win.font = 1, 0, 0",
        "win.text = %s wins",
        "win.scale = 3, 3",
        "win.displaytime = 120",
        "",
        "[WinIcon]",
        "p1.pos = 20, 40",
        "p2.pos = 300, 40",
        "",
      ].join("\n"),
    );
  });

  it("saves a blank lifebar from an empty source as an empty file", async () => {
    const written = await writeLifebarDefinition(
      new Uint8Array(),
      createBlankLifebar(),
      lifebarWasmTestOptions,
    );

    if (!written.ok) throw new Error(written.error);
    expect(written.bytes.length).toBe(0);
  });
});
