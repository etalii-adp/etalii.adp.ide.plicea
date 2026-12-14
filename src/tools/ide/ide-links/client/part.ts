/* What linking adds to the page (etalii.adp spec 113, contracts/page-part.md): the two dialogs, which the entry Link of
   a diagram's context menu (ToolHost.links) and Edit › Link › Find Potential Duplicates open. The page starts it with
   what it reaches of the page. */
import type { PagePart } from '../../../../core/client/common/tool/kit';
import { duplicates, link, reachOf } from './dialog';

export const part: PagePart = {
  start: reachOf,
  links: { link, duplicates },
};
