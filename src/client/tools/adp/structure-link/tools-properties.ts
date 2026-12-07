import { kind } from '../../../../service/tools/adp/structure-link/disk/tools-kind';
import { host } from '../../../common/tool/host';
import { type Item, type PropGroup, type PropRow } from '../../../common/tool/kit';

export const properties = (item: Item): PropGroup | false =>
  !!item.link && [
    'Linked repository',
    [
      ['Repository', host.items.repositoryOf(item.link)],
      ...(item.link.root ? [['Folder', item.link.root] satisfies PropRow] : []),
      ['Branch or tag', { ref: 1 }],
      ...(item.link.resolved ? [['Resolved commit', item.link.resolved] satisfies PropRow] : []),
      ['Access', item.kind === kind.name ? 'Nothing is read: it cannot be followed' : 'Items inside are read-only'],
    ],
  ];
