/* Watching a project's folder (research R11): Node's own recursive watching of the root folder. What it says is only a
   hint: a moment after the last one, the paths that were named are handed on to be read again. Where the system
   cannot watch a folder, as on some network drives, the levels somebody holds open are read again every two seconds,
   and the program says so once in its own output. */
import { watch as watchFolder, type FSWatcher } from 'node:fs';
import { sep } from 'node:path';

export interface Watched {
  /* paths that changed, each from the folder with / between its folders; one that ends in /. is a folder to read
     again as a whole */
  changed: (paths: string[]) => unknown;
  /* the folders to read again where nothing says what changed */
  held: () => string[];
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
    watcher = watchFolder(folder, { recursive: true, persistent: false }, (_event, name) =>
      hint(name === null ? null : String(name)),
    );
  } catch (error) {
    failed(error);
    return () => undefined;
  }
  watcher.on('error', failed);
  return () => watcher.close();
};

/* true for git's own, which is no part of a project: what changes there is the git store's to read */
const gits = (path: string): boolean => path === '.git' || path.startsWith('.git/');

/* Watches a folder until what it gives back is called. */
export function watch(folder: string, to: Watched, timing: Timing = TIMING, watcher: Watcher = recursive): () => void {
  let hints = new Set<string>();
  let settle: ReturnType<typeof setTimeout> | undefined;
  let first = 0;
  let again: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const hand = (): void => {
    settle = undefined;
    const paths = [...hints];
    hints = new Set();
    if (paths.length) void Promise.resolve(to.changed(paths)).catch(() => undefined);
  };
  const hint = (name: string | null): void => {
    if (stopped) return;
    if (name === null) for (const path of to.held()) hints.add(path);
    else {
      const path = name.split(sep).join('/');
      if (gits(path)) return;
      hints.add(path);
    }
    if (!hints.size) return;
    const now = Date.now();
    if (settle === undefined) first = now;
    else clearTimeout(settle);
    /* hints that keep coming do not keep a change from being told */
    settle = setTimeout(hand, Math.max(0, Math.min(timing.settleMs, first + timing.longestMs - now)));
    settle.unref?.();
  };
  let stop = (): void => undefined;
  const failed = (error: unknown): void => {
    if (stopped || again) return;
    stop();
    to.says?.(
      `${folder} cannot be watched for changes (${error instanceof Error ? error.message : String(error)}). The levels that are open are read again every ${timing.againMs / 1000} seconds.\n`,
    );
    again = setInterval(() => hint(null), timing.againMs);
    again.unref?.();
  };
  stop = watcher(folder, hint, failed);
  return () => {
    stopped = true;
    stop();
    if (settle !== undefined) clearTimeout(settle);
    if (again) clearInterval(again);
  };
}
