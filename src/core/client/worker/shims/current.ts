/* The one file system the worker of the online version runs the program on, and who listens to its writes (etalii.adp spec
   105, research R2): `node:fs` and `node:fs/promises` of the worker answer from it, and its `watch` hears what was
   written through it, which is all that is ever written there. */
import type { BrowserFs } from '../fs';
import { nth } from '../../../platform/present';

let used: BrowserFs | undefined;

/* the file system the program reads and writes from now on */
export function useFs(fs: BrowserFs): void {
  used = fs;
}

/* The file system of the online version, once it has one. */
export function current(): BrowserFs {
  if (!used) {
    throw new Error('The online version has no file system yet.');
  }
  return used;
}

export type Listener = (event: 'rename' | 'change', name: string | null) => void;
interface Watching {
  folder: string;
  recursive: boolean;
  listener: Listener;
}
const watching = new Set<Watching>();

/* a path was written, or is gone: every watcher of a folder it is in is told, as node:fs.watch tells, a moment later */
export function written(path: string, gone: boolean): void {
  for (const watcher of watching) {
    const folder = watcher.folder === '/' ? '' : watcher.folder;
    if (!path.startsWith(folder + '/')) {
      continue;
    }
    const below = path.slice(folder.length + 1);
    const name = watcher.recursive ? below : nth(below.split('/'), 0);
    setTimeout(() => {
      if (watching.has(watcher)) {
        watcher.listener(gone || name !== below ? 'rename' : 'change', name);
      }
    });
  }
}

export interface Watcher {
  close: () => void;
  on: (event: string, listener: (...values: unknown[]) => void) => Watcher;
  unref: () => Watcher;
  ref: () => Watcher;
}
/* Watches a folder of the online version's file system, as node:fs.watch does. */
export function watchOf(folder: string, recursive: boolean, listener: Listener): Watcher {
  const at: Watching = { folder: folder.length > 1 ? folder.replace(/(?<!\/)\/+$/, '') : folder, recursive, listener };
  watching.add(at);
  const watcher: Watcher = {
    close: () => void watching.delete(at),
    on: () => watcher,
    unref: () => watcher,
    ref: () => watcher,
  };
  return watcher;
}
