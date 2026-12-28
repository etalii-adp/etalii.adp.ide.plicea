/* What linking adds to the page (etalii.adp spec 113, contracts/page-part.md): the entry Link of a diagram's context menu
   (ToolHost.links) and Edit › Link › Find Potential Duplicates, and the two dialogs they open. The page starts it with
   what it reaches of the page. */
import type { PagePart } from '../../../../../core/client/portal/tool/kit';
import { documents, go, link, linkedMenu, linkNow } from './dialog';
import { duplicates } from './duplicates';
import { reachOf } from './link-groups';

export const part: PagePart = {
  start: reachOf,
  links: {
    /* Link, on an element of a diagram: where the element is linked, the documents it is linked in come under it */
    entry: (item, key, disabled) => ({
      label: 'Link',
      disabled: disabled ?? null,
      action: () => {
        link(item, key);
      },
      later: () => linkedMenu(item, key),
    }),
    /* Edit › Link › Find Potential Duplicates */
    editEntries: () => [
      '-',
      {
        label: 'Link',
        submenu: [
          {
            label: 'Find Potential Duplicates',
            action: () => {
              duplicates();
            },
          },
        ],
      },
    ],
    documents,
    link: linkNow,
    /* the link icon after the name of an element that is linked (label.tsx) */
    go: (item, key, from) => void go(item, key, from),
  },
};
