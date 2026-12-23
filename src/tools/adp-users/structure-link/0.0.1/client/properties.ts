import { kind } from '../tool';
import type { Item, PropGroup, PropRow, ToolHost } from '../../../../../core/client/common/tool/kit';

/* what can be done with what a link brings, in words */
const accessOf = (item: Item): string => {
  if (item.kind === kind.name) {
    return 'Nothing is read: it cannot be followed';
  }
  return item.link?.editable ? 'Items inside are changed in that folder' : 'Items inside are read-only';
};

export const linked = (item: Item, host: ToolHost): PropGroup | false =>
  !!item.link && [
    'Linked repository',
    [
      ['Repository', host.hierarchy.repositoryOf(item.link)],
      ...(item.link.root ? [['Folder', item.link.root] satisfies PropRow] : []),
      ['Branch or tag', { ref: 1 }],
      ...(item.link.resolved ? [['Resolved commit', item.link.resolved] satisfies PropRow] : []),
      ['Access', accessOf(item)],
    ],
  ];
