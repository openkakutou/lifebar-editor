import { describe, expect, it, vi } from "vitest";
import { saveFiles, saveSheetFile } from "./sheet-file.ts";

const bytes = new Uint8Array([1, 2, 3]);

describe("saveFiles", () => {
  it("writes each file in its subfolder of the picked folder, made when it is not there", async () => {
    const written: string[] = [];
    const folder = (path: string): unknown => ({
      getDirectoryHandle: async (name: string) => folder(`${path}${name}/`),
      getFileHandle: async (name: string) => ({
        createWritable: async () => ({
          write: async () => {
            written.push(`${path}${name}`);
          },
          close: async () => {},
        }),
      }),
    });
    const result = await saveFiles(
      [
        { path: "font/noto.def", bytes },
        { path: "font/noto.ttf", bytes },
        { path: "fight.sff", bytes },
      ],
      { pickDirectory: async () => folder("") as never },
    );
    expect(result).toBe("saved");
    expect(written).toEqual(["font/noto.def", "font/noto.ttf", "fight.sff"]);
  });

  it("downloads each file under its own name where there is no picker", async () => {
    const download = vi.fn();
    const result = await saveFiles(
      [
        { path: "font/noto.def", bytes },
        { path: "font/noto.ttf", bytes },
      ],
      { download },
    );
    expect(result).toBe("downloaded");
    expect(download.mock.calls.map((call) => call[1])).toEqual([
      "noto.def",
      "noto.ttf",
    ]);
  });
});

describe("saveSheetFile", () => {
  it("writes the sheet in the folder the person picks", async () => {
    const write = vi.fn(async () => {});
    const close = vi.fn(async () => {});
    const getFileHandle = vi.fn(async () => ({
      createWritable: async () => ({ write, close }),
    }));
    const result = await saveSheetFile("fight.sff", bytes, {
      pickDirectory: async () => ({ getFileHandle }) as never,
    });
    expect(result).toBe("saved");
    expect(getFileHandle).toHaveBeenCalledWith("fight.sff", { create: true });
    expect(write).toHaveBeenCalledWith(bytes);
    expect(close).toHaveBeenCalled();
  });

  it("does nothing when the picker is refused", async () => {
    const download = vi.fn();
    const result = await saveSheetFile("fight.sff", bytes, {
      pickDirectory: async () => {
        throw new DOMException("no", "AbortError");
      },
      download,
    });
    expect(result).toBe("cancelled");
    expect(download).not.toHaveBeenCalled();
  });

  it("downloads the sheet where the browser has no directory picker", async () => {
    const download = vi.fn();
    const result = await saveSheetFile("fight.sff", bytes, { download });
    expect(result).toBe("downloaded");
    expect(download).toHaveBeenCalledWith(bytes, "fight.sff");
  });
});
