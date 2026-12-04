/* A file that is being written. A program that writes a file where it is, as most do, empties it first and fills it a
   moment later. Read in that moment the file is empty, and what is made of an empty file is wrong: a page that cannot
   be read, a table without a line, a level without its settings. The folder is watched, so the file is read again once
   the change has settled (watch.ts), but until then what is wrong shows, and is told as an error.

   So a file that is empty and changed less than the time a change takes to settle ago is not taken as it is. It is
   looked at again when that time has passed since it changed, for as long as it keeps changing and no longer than a
   change is waited for at most. A file that stays empty is empty, and one that holds something is read as it is: this
   costs a file that is whole nothing. */
import { readFile, stat } from 'node:fs/promises';
import { TIMING, type Timing } from './watch';

/* how long a change takes to settle, and the longest it is waited for: the watching's own times */
export type Settles = Pick<Timing, 'settleMs' | 'longestMs'>;
export interface Clock {
  now: () => number;
  wait: (ms: number) => Promise<void>;
}
const CLOCK: Clock = { now: () => Date.now(), wait: ms => new Promise(done => setTimeout(done, ms)) };

/* What look reads of a file, once the file is filled or has been still: look says how much the file holds and the
   moment it last changed, beside what it read. */
export async function filled<T>(
  look: () => Promise<{ size: number; changedMs: number; read: T }>,
  timing: Settles = TIMING,
  clock: Clock = CLOCK,
): Promise<T> {
  const started = clock.now();
  for (;;) {
    const { size, changedMs, read } = await look();
    const ahead = changedMs - clock.now();
    /* A moment of change that is well ahead of the clock, as on a drive of another computer, says nothing of how long
       ago it was. One that is a fraction ahead is of this moment: a file is told when it changed more finely than the
       clock is read. */
    const since = Math.max(0, -ahead);
    if (size > 0 || ahead > timing.longestMs || since >= timing.settleMs) return read;
    if (clock.now() - started >= timing.longestMs) return read;
    await clock.wait(timing.settleMs - since);
  }
}

/* the bytes of a file, read once it is filled or has been still */
export const readFilled = (file: string, timing: Settles = TIMING, clock: Clock = CLOCK): Promise<Uint8Array> =>
  filled(
    async () => {
      const read = await readFile(file);
      /* a file that holds something is not asked when it changed */
      return { size: read.length, changedMs: read.length ? 0 : (await stat(file)).mtimeMs, read };
    },
    timing,
    clock,
  );
