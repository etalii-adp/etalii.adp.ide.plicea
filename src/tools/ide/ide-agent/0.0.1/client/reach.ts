/* What the Agent tool window reaches of the page: all of it is handed to the part when the page starts it (PageReach, etalii.adp
   spec 113, contracts/page-part.md), so that nothing here imports the shell. Before that, nothing is drawn. */
import type { PageReach } from '../../../../../core/client/common/tool/kit';

let reach: PageReach | undefined;
export const reachOf = (given: PageReach): void => void (reach = given);
/* the page, once it started the part */
export const page = (): PageReach | undefined => reach;
