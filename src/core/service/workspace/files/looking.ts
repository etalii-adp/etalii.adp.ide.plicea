/* Following a folder the system cannot watch, as on some network drives: everything in it is looked at every while, and
   what is another than it was is hinted by its name, as what the system watches is (watch.ts). */
import { ignored } from '../../../log';
import { join } from 'node:path';
import { lstatIfThere, readdir } from '../../../files';
import { INSTALLED, PACKAGES } from '../checks/folder-checks';

/* A look that takes long, as at a large project over a slow connection, is followed by a pause that is this many times as
   long, so that looking never takes most of the time. */
const PAUSES = 4;
/* how many files are looked at side by side */
const SIDE_BY_SIDE = 32;

/* what is in a folder by now: each path from it, with what tells whether it is another */
async function seenIn(root: string, stopped: () => boolean): Promise<Map<string, string>> {
  const seen = new Map<string, string>();
  const folders = [''];
  for (const folder of folders) {
    /* a folder that is gone by now holds nothing */
    const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(() => []);
    const packages = folder.split('/').at(-1) === PACKAGES;
    const files: string[] = [];
    for (const entry of entries) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (path === '.git' || stopped()) {
        continue;
      }
      if (!entry.isDirectory()) {
        /* of packages, only what is written once they are all there */
        if (!packages || INSTALLED.has(entry.name)) {
          files.push(path);
        }
      } else if (!packages) {
        seen.set(path, 'folder');
        folders.push(path);
      }
    }
    for (let from = 0; from < files.length; from += SIDE_BY_SIDE) {
      await Promise.all(
        files.slice(from, from + SIDE_BY_SIDE).map(async path => {
          const about = await lstatIfThere(join(root, path)).catch(ignored('workspace/looking'));
          if (about) {
            seen.set(path, `${about.size}/${about.mtimeMs}`);
          }
        }),
      );
    }
  }
  return seen;
}

/** Looks at a folder every while until what it gives back is called, and hints what changed in it since the look before;
    at the first look, that something may have. */
export function look(root: string, againMs: number, hint: (path: string | null) => void): () => void {
  let stopped = false as boolean;
  let was: Map<string, string> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pauseMs = againMs;
  const once = async (): Promise<void> => {
    const began = Date.now();
    const now = await seenIn(root, () => stopped);
    if (stopped) {
      return;
    }
    if (!was) {
      hint(null);
    }
    for (const path of was ? new Set([...was.keys(), ...now.keys()]) : []) {
      if (was?.get(path) !== now.get(path)) {
        hint(path);
      }
    }
    was = now;
    pauseMs = Math.max(againMs, (Date.now() - began) * PAUSES);
  };
  const later = (ms: number): void => {
    timer = setTimeout(() => {
      void once()
        .catch(ignored('workspace/looking'))
        .then(() => {
          if (!stopped) {
            later(pauseMs);
          }
        });
    }, ms);
    (timer as { unref?: () => void }).unref?.();
  };
  later(0);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
