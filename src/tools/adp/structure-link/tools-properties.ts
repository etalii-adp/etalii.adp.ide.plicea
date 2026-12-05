/* What the Properties say of a link beside what they say of every item: the repository it leads into and the folder
   there, the branch or the tag it follows, and the commit that is read. A link shows as the element it leads to, so
   this is said of an item that has a link, whatever kind it shows as; one that cannot be followed shows as a link. */
import { repositoryOf } from '../../../common/ide/model';
import type { Item, PropGroup, PropRow } from '../../../common/ide/types';
import { kind } from './tools-kind';

export const properties = (item: Item): PropGroup | false =>
  !!item.link && [
    'Linked repository',
    [
      ['Repository', repositoryOf(item.link)],
      ...(item.link.root ? [['Folder', item.link.root] satisfies PropRow] : []),
      ['Branch or tag', { ref: 1 }],
      ...(item.link.resolved ? [['Resolved commit', item.link.resolved] satisfies PropRow] : []),
      ['Access', item.kind === kind.name ? 'Nothing is read: it cannot be followed' : 'Items inside are read-only'],
    ],
  ];
