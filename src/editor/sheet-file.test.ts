import { describe, expect, it, vi } from "vitest";
import { saveSheetFile } from "./sheet-file.ts";

const bytes = new Uint8Array([1, 2, 3]);

describe("saveSheetFile", () => {
  it("writes the sheet in the folder the person picks", async () => {
    const write = vi.fn(async () => {});
    const close = vi.fn(async () => {});
    const getFileHandle = vi.fn(async () => ({
      createWritable: async () => ({ write, close }),
    }));
    const result = await saveSheetFile("fight.sff", bytes, {
      pickDirectory: async () => ({ getFileHandle }),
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
