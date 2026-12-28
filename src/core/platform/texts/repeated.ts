/* A file of Plicea that the website refuses for a moment, as it does while a new version is published, is asked for again
   by whoever loads it: the online version's worker, and the pages for the packages of the tools. A page's own scripts
   are asked for again by the page as a whole (src/core/client/portal/dialogs/refused.ts). */

/** How long to wait before each further try at a file that did not load, in ms. */
const FILES: readonly number[] = [500, 1500, 4000];

/** What `ask` answers, asked again after each of `waits` where it fails; what went wrong last is thrown. */
export async function repeated<T>(ask: () => Promise<T>, waits: readonly number[] = FILES): Promise<T> {
  for (const wait of waits) {
    try {
      return await ask();
    } catch {
      await new Promise(done => setTimeout(done, wait));
    }
  }
  return ask();
}
