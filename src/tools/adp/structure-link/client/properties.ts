import { kind } from '../disk/kind';
import { type Item, type PropGroup, type PropRow, type ToolHost } from '../../../../core/client/common/tool/kit';

export const linked = (item: Item, host: ToolHost): PropGroup | false =>
  !!item.link && [
    'Linked repository',
    [
      ['Repository', host.hierarchy.repositoryOf(item.link)],
      ...(item.link.root ? [['Folder', item.link.root] satisfies PropRow] : []),
      ['Branch or tag', { ref: 1 }],
      ...(item.link.resolved ? [['Resolved commit', item.link.resolved] satisfies PropRow] : []),
      ['Access', item.kind === kind.name ? 'Nothing is read: it cannot be followed' : 'Items inside are read-only'],
    ],
  ];
