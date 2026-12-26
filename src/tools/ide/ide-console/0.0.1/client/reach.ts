/* What the console reaches of the page: all of it is handed to the part when the page starts it (PageReach, etalii.adp
   spec 113, contracts/page-part.md), so that nothing here imports the shell. Before that nothing is written. */
import type { PageReach, PartOwn } from '../../../../../core/client/common/tool/kit';

let reach: PageReach | undefined;
let own: PartOwn | undefined;
export const reachOf = (given: PageReach): void => {
  reach = given;
  own = given.own();
};
/* the page, once it started the part */
export const page = (): PageReach | undefined => reach;
/* what is drawn of the console reads this, and what changes it says so */
export const read = (): void => own?.read();
export const changed = (): void => own?.changed();
