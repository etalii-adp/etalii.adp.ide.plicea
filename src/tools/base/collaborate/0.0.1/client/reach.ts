/* What collaborate reaches of the page: handed to its part when the page starts it (PageReach, etalii.adp spec 113,
   contracts/page-part.md), so that nothing here imports the shell. */
import type { PageReach, SharedPage } from '../../../../../core/client/common/tool/kit';

let reach: PageReach | undefined;
export const reachOf = (given: PageReach): void => void (reach = given);
const page = (): PageReach => {
  if (!reach) {
    throw new Error('collaboration is asked for before the page started it');
  }
  return reach;
};
/* what a collaboration needs of the page that hosts it */
export const sharedPage = (): SharedPage => page().sharedPage;
/* the name of the person who signed in */
export const userName = (): string => page().storage().identity.user.name;
type Popups = PageReach['popups'];
export const dialog: Popups['dialog'] = (...given) => {
  page().popups.dialog(...given);
};
export const toast: Popups['toast'] = (...given) => {
  page().popups.toast(...given);
};
export const copy: Popups['copy'] = text => {
  page().popups.copy(text);
};
export const failed: PageReach['failed'] = (...given) => {
  page().failed(...given);
};
