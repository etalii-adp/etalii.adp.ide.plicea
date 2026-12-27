/* Watching a project's folder (research R11): Node's own recursive watching of the root folder, and on Linux every
   folder by itself. What it says is only a hint: a moment after the last one, the paths that were named are handed on
   to be read again. Where the system cannot watch a folder, as on some network drives, the levels somebody holds open
   are read again every two seconds, and the program says so once in its own output. */
import { ignored } from '../../log';
import { watch as watchFolder, type FSWatcher } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { isBeside } from './beside';

export interface Watched {
  /* paths that changed, each from the folder with / between its folders; one that ends in /. is a folder to read
     again as a whole */
  changed: (paths: string[]) => unknown;
  /* the folders to read again every while, where the system cannot watch */
  held: () => string[];
  /* the folders to read again where the system says that something changed and not what, as Windows does when more
     changed at once than it keeps: every folder that was read. Left out, they are the ones of held */
  read?: () => string[];
  /* a line of the program's output */
  says?: (text: string) => void;
}
export interface Timing {
  /* how long after the last hint the paths are handed on, and the longest a hint waits while more keep coming */
  settleMs: number;
  longestMs: number;
  /* how often the folders are read again where watching fails */
  againMs: number;
}
export const TIMING: Timing = { settleMs: 100, longestMs: 1000, againMs: 2000 };

/* how the system watches a folder; a test hands in one that fails */
export type Watcher = (
  folder: string,
  hint: (path: string | null) => void,
  failed: (error: unknown) => void,
) => () => void;
const recursive: Watcher = (folder, hint, failed) => {
  let watcher: FSWatcher;
  try {
    watcher = watchFolder(folder, { recursive: true, persistent: false }, (_event, name) => {
      hint(name === null ? null : String(name));
    });
  } catch (error) {
    failed(error);
    return () => undefined;
  }
  watcher.on('error', failed);
  return () => {
    watcher.close();
  };
};

/* true for git's own, which is no part of a project: what changes there is the git store's to read */
const gits = (path: string): boolean => path === '.git' || path.startsWith('.git/');
/* true for the file the program writes beside one it replaces. It is there for a moment and is the program's own: told
   as a file that changed, it would be a change of somebody else to the page whose own change wrote it, right after
   that change. */
const written = (path: string): boolean => isBeside(path.slice(path.lastIndexOf('/') + 1));

/* Every folder watched by itself. Node's recursive watching on Linux watches each file by itself and holds on to the
   file it first saw under a name, so a file that was replaced by another, as git, many editors and this program write
   one, is not watched any more (seen with Node 22). A folder that is watched names whatever changes in it, whichever
   file is under the name. Paths are from the root with / between their folders, and the root is ''. */
export const byFolder: Watcher = (root, hint, failed) => {
  const watched = new Map<string, { watcher: FSWatcher; file: number }>();
  let stopped = false as boolean;
  const isStopped = (): boolean => stopped;
  const under = (path: string, name: string): string => (path ? `${path}/${name}` : name);
  /* lets a folder go, with the folders in it */
  const drop = (path: string): void => {
    for (const [at, { watcher }] of watched) {
      if (!path || at === path || at.startsWith(path + '/')) {
        watcher.close();
        watched.delete(at);
      }
    }
  };
  /* Watches a folder and the folders in it. Of one that was made while its folder was watched already, what is in it
     is hinted: it may have been made before this watched it. */
  const add = async (path: string, fresh: boolean): Promise<void> => {
    if (stopped || gits(path)) {
      return;
    }
    const folder = path ? join(root, path) : root;
    const about = await lstat(folder).catch(() => null);
    const was = watched.get(path);
    /* a folder that is gone, or is another than the one that was there, is no longer the one that is watched */
    if (was && was.file !== about?.ino) {
      drop(path);
    } else if (was) {
      return;
    }
    if (isStopped() || !about?.isDirectory()) {
      return;
    }
    let watcher: FSWatcher;
    try {
      watcher = watchFolder(folder, { persistent: false }, (event, name) => {
        if (name === null) {
          hint(null);
          return;
        }
        const child = under(path, String(name));
        hint(child);
        /* something was made, is gone or has another name: a folder that is new is watched, one that is gone is let
           go, and so is this folder where it is the one that is gone */
        if (event === 'rename') {
          void add(child, true).then(() => add(path, true));
        }
      });
    } catch (error) {
      /* a folder that is gone by now is not watched; anything else is the system refusing */
      if (path && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }
      if (!isStopped()) {
        failed(error);
      }
      return;
    }
    watcher.on('error', error => {
      if (path) {
        drop(path);
      } else if (!stopped) {
        failed(error);
      }
    });
    watched.set(path, { watcher, file: about.ino });
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    if (fresh) {
      for (const entry of entries) {
        hint(under(path, entry.name));
      }
    }
    await Promise.all(entries.filter(entry => entry.isDirectory()).map(entry => add(under(path, entry.name), fresh)));
  };
  void add('', false);
  return () => {
    stopped = true;
    drop('');
  };
};

/* Watches a folder until what it gives back is called. */
export function watch(
  folder: string,
  to: Watched,
  timing: Timing = TIMING,
  watcher: Watcher = process.platform === 'linux' ? byFolder : recursive,
): () => void {
  let hints = new Set<string>();
  let settle: ReturnType<typeof setTimeout> | undefined;
  let first = 0;
  let again: ReturnType<typeof setInterval> | undefined;
  let stopped = false as boolean;
  const hand = (): void => {
    settle = undefined;
    const paths = [...hints];
    hints = new Set();
    if (paths.length) {
      void Promise.resolve(to.changed(paths)).catch(ignored('workspace/watch'));
    }
  };
  const hint = (name: string | null, folders = to.read ?? to.held): void => {
    if (stopped) {
      return;
    }
    if (name === null) {
      for (const path of folders()) {
        hints.add(path);
      }
    } else {
      const path = name.split(sep).join('/');
      if (gits(path) || written(path)) {
        return;
      }
      hints.add(path);
    }
    if (!hints.size) {
      return;
    }
    const now = Date.now();
    if (settle === undefined) {
      first = now;
    } else {
      clearTimeout(settle);
    }
    /* hints that keep coming do not keep a change from being told */
    settle = setTimeout(hand, Math.max(0, Math.min(timing.settleMs, first + timing.longestMs - now)));
    (settle as { unref?: () => void }).unref?.();
  };
  let stop = (): void => undefined;
  const failed = (error: unknown): void => {
    if (stopped || again) {
      return;
    }
    stop();
    to.says?.(
      `${folder} cannot be watched for changes (${error instanceof Error ? error.message : String(error)}). The levels that are open are read again every ${timing.againMs / 1000} seconds.\n`,
    );
    again = setInterval(() => {
      hint(null, to.held);
    }, timing.againMs);
    (again as { unref?: () => void }).unref?.();
  };
  stop = watcher(folder, hint, failed);
  return () => {
    stopped = true;
    stop();
    if (settle !== undefined) {
      clearTimeout(settle);
    }
    if (again) {
      clearInterval(again);
    }
  };
}
