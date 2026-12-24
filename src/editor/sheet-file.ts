// Where a sheet made from pictures goes: into the lifebar's folder when the
// browser lets a page write one (`showDirectoryPicker`), else a download the
// person moves beside the lifebar file.
import { defaultTriggerDownload } from "./save-export.ts";

interface WritableHandle {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
}
interface DirectoryHandle {
  getFileHandle(
    name: string,
    options: { create: boolean },
  ): Promise<{ createWritable(): Promise<WritableHandle> }>;
}

export interface SheetFileDeps {
  /** The browser's directory picker, absent where it is not offered. */
  pickDirectory?: () => Promise<DirectoryHandle>;
  download?: (bytes: Uint8Array, fileName: string) => void;
}

export type SheetFileResult = "saved" | "downloaded" | "cancelled";

function browserPicker(): (() => Promise<DirectoryHandle>) | undefined {
  const picker = (
    globalThis as unknown as {
      showDirectoryPicker?: (o: {
        mode: "readwrite";
      }) => Promise<DirectoryHandle>;
    }
  ).showDirectoryPicker;
  if (picker === undefined) return undefined;
  return () => picker({ mode: "readwrite" });
}

/** Writes `bytes` as `fileName` in a folder the person picks, or downloads it. A refused picker is "cancelled". */
export async function saveSheetFile(
  fileName: string,
  bytes: Uint8Array,
  deps: SheetFileDeps = {},
): Promise<SheetFileResult> {
  const pick = deps.pickDirectory ?? browserPicker();
  if (pick === undefined) {
    (deps.download ?? defaultTriggerDownload)(bytes, fileName);
    return "downloaded";
  }
  let folder: DirectoryHandle;
  try {
    folder = await pick();
  } catch {
    return "cancelled";
  }
  const file = await folder.getFileHandle(fileName, { create: true });
  const writable = await file.createWritable();
  await writable.write(bytes);
  await writable.close();
  return "saved";
}
