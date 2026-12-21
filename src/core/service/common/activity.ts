/* What a person waits for goes first: the calls of the pages, and the pages themselves where the program serves them,
   are counted here while they are answered, and work that nobody waits for, as looking at every file of a large
   project, waits until nothing was asked for a moment. A project of ten thousand files that is looked at while it opens
   took up to half the time its first screen took, on the same thread as that screen (SC-013). */

/* how long nothing is asked for before work that nobody waits for goes on */
export const QUIET_MS = 1000;
/* how long in all such work gives way: past that it goes on whatever is asked, so that what a busy page waits for
   later is found all the same */
export const GIVES_WAY_MS = 5000;

/* the answers that are under way, and when the last of them ended */
let underWay = 0;
let lastMs = 0;
let clock: () => number = () => Date.now();
let wait: (ms: number) => Promise<void> = ms => new Promise(done => setTimeout(done, ms));

/* a call or a page is answered: what it answers with ends it */
export function asked(): () => void {
  underWay++;
  lastMs = clock();
  let ended = false;
  return () => {
    if (ended) {
      return;
    }
    ended = true;
    underWay--;
    lastMs = clock();
  };
}

/* the time the work of one background task gave way so far, which it keeps in its own count */
export interface GivingWay {
  spentMs: number;
}
/* Done once nothing is asked for and nothing was for QUIET_MS, or at once where the task gave way for GIVES_WAY_MS in
   all. */
export async function quiet(task: GivingWay): Promise<void> {
  for (;;) {
    const now = clock();
    const still = underWay ? QUIET_MS : QUIET_MS - (now - lastMs);
    if (still <= 0 || task.spentMs >= GIVES_WAY_MS) {
      return;
    }
    const step = Math.min(still, GIVES_WAY_MS - task.spentMs);
    await wait(step);
    task.spentMs += step;
  }
}

/* for the tests: a clock and a wait of their own, and nothing under way */
export function activityFor(test: { now: () => number; wait: (ms: number) => Promise<void> }): void {
  clock = test.now;
  wait = test.wait;
  underWay = 0;
  lastMs = 0;
}
