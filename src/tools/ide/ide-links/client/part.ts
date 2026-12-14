/* What linking adds to the page (etalii.adp spec 113, contracts/page-part.md): the entry Link of a diagram's context menu
   (ToolHost.links) and Edit › Link › Find Potential Duplicates, and the two dialogs they open. The page starts it with
   what it reaches of the page. */
import type { PagePart } from '../../../../core/client/common/tool/kit';
import { duplicates, link, reachOf } from './dialog';

export const part: PagePart = {
  start: reachOf,
  links: {
    /* Link, on an element of a diagram */
    entry: (item, key, disabled) => ({ label: 'Link', disabled: disabled ?? null, action: () => link(item, key) }),
    /* Edit › Link › Find Potential Duplicates */
    editEntries: () => [
      '-',
      { label: 'Link', submenu: [{ label: 'Find Potential Duplicates', action: () => duplicates() }] },
    ],
  },
};
