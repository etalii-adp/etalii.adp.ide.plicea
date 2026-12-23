/* A file that is being written. A program that writes a file where it is, as most do, empties it first and fills it a
   moment later. Read in that moment the file is empty, and what is made of an empty file is wrong: a page that cannot
   be read, a table without a line, a level without its settings. The folder is watched, so the file is read again once
   the change has settled (watch.ts), but until then what is wrong shows, and is told as an error.

   So a file that is empty and changed less than the time a change takes to settle ago is not taken as it is. It is
   looked at again when that time has passed since it changed, for as long as it keeps changing and no longer than a
   change is waited for at most. A file that stays empty is empty, and one that holds something is read as it is: this
   costs a file that is whole nothing.

   A file that is being emptied is empty before it says that it changed: the system sets its length to nothing first
   and writes down the moment of the change last, and a look in between finds an empty file that changed whenever it
   was written before, which may be long ago. That in between is short, and a program that follows a file looks at it
   again and again in the moments it is written, so it is met: a page showed for a moment that it cannot be read. What
   tells such a file from one that was left empty is what it was before. So it is remembered when a file changed that
   was found holding something, and a file that is empty and changed at that very moment is being emptied: it is looked
   at again when a change has had the time to settle, and is empty when it is then as it was. A file that was never
   found holding something is not known this way, and is taken by when it says it changed alone. */
import { stat } from 'node:fs/promises';
import { readBytes } from '../../files';
import { TIMING, type Timing } from './watch';

/* how long a change takes to settle, and the longest it is waited for: the watching's own times */
export type Settles = Pick<Timing, 'settleMs' | 'longestMs'>;
export interface Clock {
  now: () => number;
  wait: (ms: number) => Promise<void>;
}
const CLOCK: Clock = { now: () => Date.now(), wait: ms => new Promise(done => setTimeout(done, ms)) };

/* the moment of change each file had when it was last found holding something, by where the file is */
export type Whole = Map<string, number>;

/* What look reads of a file, once the file is filled or has been still: look says how much the file holds and the
   moment it last changed, beside what it read; a moment that was not asked is 0. known is what is remembered of the
   file, where something is: one that is found holding something is remembered with its moment of change. */
export async function filled<T>(
  look: () => Promise<{ size: number; changedMs: number; read: T }>,
  timing: Settles = TIMING,
  clock: Clock = CLOCK,
  known?: { whole: Whole; file: string },
): Promise<T> {
  const started = clock.now();
  /* the moment of change the file had when it was found empty at the look before */
  let before: number | undefined;
  for (;;) {
    const { size, changedMs, read } = await look();
    if (size > 0) {
      if (known && changedMs) {
        known.whole.set(known.file, changedMs);
      }
      return read;
    }
    /* Empty, and changed when it held something: it is being emptied, and does not say so yet. Found so once more, a
       change's time later, it is empty. */
    const emptying = known?.whole.get(known.file) === changedMs && before !== changedMs;
    const ahead = changedMs - clock.now();
    /* A moment of change that is well ahead of the clock, as on a drive of another computer, says nothing of how long
       ago it was. One that is a fraction ahead is of this moment: a file is told when it changed more finely than the
       clock is read. */
    const since = Math.max(0, -ahead);
    if (!emptying && (ahead > timing.longestMs || since >= timing.settleMs)) {
      known?.whole.delete(known.file);
      return read;
    }
    if (clock.now() - started >= timing.longestMs) {
      return read;
    }
    before = changedMs;
    await clock.wait(emptying ? timing.settleMs : timing.settleMs - since);
  }
}

/* The bytes of a file, read once it is filled or has been still. With whole, what is remembered of the files of a
   project, a file that holds something is asked when it changed as well, and is remembered. */
export const readFilled = (
  file: string,
  timing: Settles = TIMING,
  clock: Clock = CLOCK,
  whole?: Whole,
): Promise<Uint8Array> =>
  filled(
    async () => {
      const read = await readBytes(file);
      /* a file that holds something is not asked when it changed, unless that is remembered */
      if (read.length && !whole) {
        return { size: read.length, changedMs: 0, read };
      }
      const about = await stat(file);
      /* what was read is of a moment before: a file that is empty by now did not hold it at the moment it says */
      return { size: read.length, changedMs: read.length && !about.size ? 0 : about.mtimeMs, read };
    },
    timing,
    clock,
    whole && { whole, file },
  );
