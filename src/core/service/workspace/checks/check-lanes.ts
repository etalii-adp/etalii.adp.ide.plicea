/* Who checks next (ask-check.ts): the checks are done one after the other in one worker, and only where one takes long do
   those that wait for it go on in another, so that a check that never ends holds up no other for longer than a moment,
   and no more workers run than there is need of. What was asked last is done first: the file that somebody changes now is
   checked before the many that are still to be checked since the project was opened. One that somebody waits for goes
   before all others, however long ago it was asked. */

/* how long those that wait do so before they go on beside the ones that run */
const PATIENCE_MS = 500;
/* how many run beside each other at most */
const LANES = 3;

/** A check that was asked for, as whoever asked for it knows it. */
export interface Turn {
  /* whether the file is still the one that was asked about */
  readonly still: () => boolean;
  /* whether somebody waits for it, by now */
  readonly wanted: boolean;
}

interface Waiting {
  readonly turn: Turn | undefined;
  readonly begin: (lane: number) => void;
}

/** The lanes checks are done in, each numbered from 0, with one check at a time in each. */
export class CheckLanes {
  private readonly waiting: Waiting[] = [];
  /* since when the check of each lane that has one runs */
  private readonly running = new Map<number, number>();
  private again: ReturnType<typeof setTimeout> | undefined;

  /** Does a check once a lane is free for it, which it is told the number of. */
  in<T>(check: (lane: number) => Promise<T>, turn?: Turn): Promise<T> {
    return new Promise((done, failed) => {
      this.waiting.push({
        turn,
        begin: lane => {
          this.running.set(lane, Date.now());
          check(lane)
            .then(done, failed)
            .finally(() => {
              this.running.delete(lane);
              this.next();
            });
        },
      });
      this.next();
    });
  }

  private next(): void {
    clearTimeout(this.again);
    if (!this.waiting.length) {
      return;
    }
    const lane = Array.from({ length: LANES }, (_, at) => at).find(at => !this.running.has(at));
    if (lane === undefined) {
      return;
    }
    const left = PATIENCE_MS - (Date.now() - Math.max(0, ...this.running.values()));
    if (this.running.size && left > 0) {
      this.again = setTimeout(() => {
        this.next();
      }, left);
      return;
    }
    const wanted = this.waiting.findLastIndex(one => one.turn?.wanted);
    this.waiting.splice(wanted, 1).at(0)?.begin(lane);
    this.next();
  }
}
