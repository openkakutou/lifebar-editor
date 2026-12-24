// Where a sheet made from pictures goes: into the lifebar's folder when the
// browser lets a page write one (`showDirectoryPicker`), else a download the
// person moves beside the lifebar file.
import { defaultTriggerDownload } from "./save-export.ts";

interface WritableHandle {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
}
interface DirectoryHandle {
  getDirectoryHandle(
    name: string,
    options: { create: boolean },
  ): Promise<DirectoryHandle>;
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

export interface FileToSave {
  /** Where the file goes under the folder, with `/`: `font/noto.def`. */
  path: string;
  bytes: Uint8Array;
}

/**
 * Writes the files under a folder the person picks (their subfolders made), or
 * downloads each under its own name. A refused picker is "cancelled".
 */
export async function saveFiles(
  files: readonly FileToSave[],
  deps: SheetFileDeps = {},
): Promise<SheetFileResult> {
  const pick = deps.pickDirectory ?? browserPicker();
  if (pick === undefined) {
    const download = deps.download ?? defaultTriggerDownload;
    for (const file of files) {
      download(file.bytes, file.path.slice(file.path.lastIndexOf("/") + 1));
    }
    return "downloaded";
  }
  let root: DirectoryHandle;
  try {
    root = await pick();
  } catch {
    return "cancelled";
  }
  for (const file of files) {
    const names = file.path.split("/");
    const fileName = names.pop() ?? file.path;
    let folder = root;
    for (const name of names) {
      folder = await folder.getDirectoryHandle(name, { create: true });
    }
    const handle = await folder.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(file.bytes);
    await writable.close();
  }
  return "saved";
}

/** Writes `bytes` as `fileName` in a folder the person picks, or downloads it. A refused picker is "cancelled". */
export function saveSheetFile(
  fileName: string,
  bytes: Uint8Array,
  deps: SheetFileDeps = {},
): Promise<SheetFileResult> {
  return saveFiles([{ path: fileName, bytes }], deps);
}
