/* What debugging reaches of the page: all of it is handed to the part when the page starts it (PageReach, etalii.adp
   spec 113, contracts/page-part.md), so that nothing here imports the shell. Before that, nothing is debugged. */
import type { PageReach, PartOwn } from '../../../../../core/client/common/tool/kit';

let reach: PageReach | undefined;
let own: PartOwn | undefined;
export const reachOf = (given: PageReach): void => {
  reach = given;
  own = given.own();
};
/* the page, once it started the part */
export const page = (): PageReach | undefined => reach;
/* what is drawn of debugging reads this, and what changes it says so: the code editor and the Debug tool window are
   drawn again */
export const read = (): void => own?.read();
export const changed = (): void => own?.changed();
/* what the code editor marks changed as well: the breakpoints, or where the program stopped */
export const marked = (): void => {
  changed();
  reach?.redrawDocument();
};
/* shows the Problems, where a tool said why a program could not be debugged: nothing else opens then, and a person who
   asked to debug would see nothing happen */
export const showProblems = (): void => {
  if (reach?.windows.offered('problems')) {
    reach.windows.show('problems');
  }
};
