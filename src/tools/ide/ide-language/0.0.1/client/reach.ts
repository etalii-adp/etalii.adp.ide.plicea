/* What the part for languages reaches of the page: all of it is handed to the part when the page starts it (PageReach,
   etalii.adp spec 113, contracts/page-part.md), so that nothing here imports the shell. Before that, no file is told. */
import type { PageReach, PartOwn } from '../../../../../core/client/common/tool/kit';

let reach: PageReach | undefined;
let own: PartOwn | undefined;
const started: Array<(given: PageReach) => void> = [];
/* what is done once the page started the part */
export const onStart = (run: (given: PageReach) => void): void => void started.push(run);
export const reachOf = (given: PageReach): void => {
  reach = given;
  own = given.own();
  for (const run of started) {
    run(given);
  }
};
/* the page, once it started the part */
export const page = (): PageReach | undefined => reach;
/* what is drawn of a language reads this, and what changes it says so: the status bar and the code editor are drawn
   again */
export const read = (): void => own?.read();
export const changed = (): void => own?.changed();
/* what the code editor marks changed as well: what was found in the file it shows */
export const marked = (): void => {
  changed();
  reach?.redrawDocument();
};
