/* Renaming as the program does it. On Windows a file that another program holds open for a moment, as a virus
   scanner, the search index and git do with a file that was written just before, cannot be renamed, renamed over or
   moved away, and the system refuses with a code that also means "not allowed". It is tried again for a short while,
   as editors and npm do; what is still refused after that is refused. */
import { rename } from 'node:fs/promises';

const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
/* how it is done: a test hands in a system that refuses a few times, and says that it is to be tried again */
export const renaming = {
  rename: rename as (from: string, to: string) => Promise<void>,
  again: process.platform === 'win32',
  /* the waits between the tries in milliseconds, 1.3 seconds in all */
  waits: [10, 20, 40, 80, 160, 320, 640],
};

/* Renames a file or folder, trying again for a while where another program still holds it, as on Windows. */
export async function renameSoon(from: string, to: string): Promise<void> {
  for (let tries = 0; ; tries++) {
    try {
      await renaming.rename(from, to);
      return;
    } catch (error) {
      const wait = renaming.waits[tries];
      if (!renaming.again || wait === undefined || !BUSY.has((error as NodeJS.ErrnoException).code ?? '')) {
        throw error;
      }
      await new Promise(next => setTimeout(next, wait));
    }
  }
}
