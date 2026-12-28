/* Save As: an item, or a file or a folder of the File System view, saved to the computer of the person who looks at
   the page in a browser, as plicea.net is. A file is saved as it is on disk. A folder is saved whole, with every file
   under it: into a folder the person picks, where the browser lets a page write one (Chrome and Edge), and otherwise
   as a ZIP archive the browser downloads. The desktop app has the files on the computer already, and offers no Save
   As (app.ts). */
import { toast } from '../../dialogs/popups';
import { inApp } from '../app/app';
import { failed } from '../failed';
import { embedded, ownerOf, path } from '../model';
import { fileOf } from '../model/shown-items';
import { openedProject, refused } from '../storage';
import type { Item } from '../types';
import { ZIP_MOST_BYTES, ZIP_MOST_FILES, zipOf } from './zip';
import { present, nonEmpty } from '../../../../platform/present';

/* what the browser offers a page to save with, where it does: Chrome and Edge, and no other yet */
interface Writable {
  write: (data: BlobPart) => Promise<void>;
  close: () => Promise<void>;
}
interface FileHandle {
  createWritable: () => Promise<Writable>;
}
interface FolderHandle {
  getDirectoryHandle: (name: string, options: { create: boolean }) => Promise<FolderHandle>;
  getFileHandle: (name: string, options: { create: boolean }) => Promise<FileHandle>;
}
interface Pickers {
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileHandle>;
  showDirectoryPicker?: (options: { mode: 'readwrite'; id?: string }) => Promise<FolderHandle>;
}
const pickers = (): Pickers => window as Pickers;

/* whether the page offers Save As: in a browser, and not in the desktop app */
export const offersSaveAs = (): boolean => !inApp();

/* why an item cannot be saved on its own, or null where it can */
export const unsavable = (item: Item): string | null =>
  !item.pseudo && embedded(item) ? 'Kept inside the file of its level' : null;

/* the name it is saved under: its name on disk */
const nameOf = (item: Item): string =>
  nonEmpty(item.pseudo ? item.name : path(item).split('/').pop()) ?? nonEmpty(item.name) ?? 'project';

/* a person who closes the browser's dialog has chosen not to save, which is no fault */
const cancelled = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';
/* a browser that refuses its dialog to a page, as it does once the click that asked for it is too long ago */
const notAllowed = (error: unknown): boolean =>
  error instanceof DOMException && (error.name === 'SecurityError' || error.name === 'NotAllowedError');

/* hands bytes to the browser as a download of a name */
function download(bytes: Uint8Array<ArrayBuffer>, name: string, type = 'application/octet-stream'): void {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/* Saves an item, or a file or a folder of the File System view, to the computer: a file as itself, a folder whole. */
export async function saveAs(item: Item): Promise<void> {
  const owner = ownerOf(item);
  const under = item.pseudo ? fileOf(item) : '';
  const name = nameOf(item);
  try {
    const listed = await openedProject().content.filesUnder(owner, under);
    if (listed.folder) {
      await saveFolder(owner, under, name, listed.files);
    } else {
      await saveFile(owner, under, name);
    }
  } catch (error) {
    if (cancelled(error)) {
      return;
    }
    refused(error);
  }
}

async function saveFile(owner: Item, under: string, name: string): Promise<void> {
  const { showSaveFilePicker } = pickers();
  if (showSaveFilePicker) {
    let handle: FileHandle | null = null;
    try {
      handle = await showSaveFilePicker.call(window, { suggestedName: name });
    } catch (error) {
      if (!notAllowed(error)) {
        throw error;
      }
    }
    if (handle) {
      const bytes = await openedProject().content.bytes(owner, under);
      const writable = await handle.createWritable();
      await writable.write(bytes as BlobPart);
      await writable.close();
      toast(`Saved ${name}.`);
      return;
    }
  }
  download((await openedProject().content.bytes(owner, under)) as Uint8Array<ArrayBuffer>, name);
}

async function saveFolder(
  owner: Item,
  under: string,
  name: string,
  files: ReadonlyArray<{ path: string; size: number }>,
): Promise<void> {
  const prefix = under ? under + '/' : '';
  const { showDirectoryPicker } = pickers();
  if (showDirectoryPicker) {
    let chosen: FolderHandle | null = null;
    try {
      chosen = await showDirectoryPicker.call(window, { mode: 'readwrite', id: 'plicea-save-as' });
    } catch (error) {
      if (!notAllowed(error)) {
        throw error;
      }
    }
    if (chosen) {
      toast(`Saving ${plural(files.length, 'file')} of ${name}…`);
      const top = await chosen.getDirectoryHandle(name, { create: true });
      for (const file of files) {
        const parts = file.path.split('/');
        let folder = top;
        for (const part of parts.slice(0, -1)) {
          folder = await folder.getDirectoryHandle(part, { create: true });
        }
        const handle = await folder.getFileHandle(present(parts.at(-1), 'parts.at(-1)'), { create: true });
        const writable = await handle.createWritable();
        await writable.write((await openedProject().content.bytes(owner, prefix + file.path)) as BlobPart);
        await writable.close();
      }
      toast(`Saved ${name} with ${plural(files.length, 'file')} in the folder you chose.`);
      return;
    }
  }
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (files.length > ZIP_MOST_FILES || total > ZIP_MOST_BYTES / 2) {
    failed(`${name} holds too much to download as one ZIP archive. Save the folders in it one at a time.`);
    return;
  }
  toast(`Packing ${plural(files.length, 'file')} of ${name} into ${name}.zip…`);
  const read: Array<{ path: string; bytes: Uint8Array }> = [];
  for (const file of files) {
    read.push({ path: `${name}/${file.path}`, bytes: await openedProject().content.bytes(owner, prefix + file.path) });
  }
  download(zipOf(read), `${name}.zip`, 'application/zip');
  toast(`Downloaded ${name}.zip with ${plural(files.length, 'file')}.`);
}
