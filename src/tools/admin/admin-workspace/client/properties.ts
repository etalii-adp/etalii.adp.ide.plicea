import { calculate, detailsOf, sizeOf, sizeWords, stop, when } from '../../admin-repository/client/public';
import { type Item, type PropGroup, type PropRow, type ToolHost } from '../../../../core/client/common/tool/kit';

export const sizeGroup = (item: Item, host: ToolHost): PropGroup => {
  const size = sizeOf(host, item);
  const counting = size?.state === 'counting';
  return [
    'Size on disk',
    [
      ['Size', sizeWords(size)],
      ...(size?.at ? [['Counted', when(size.at)] satisfies PropRow] : []),
      [
        '',
        counting
          ? { action: 'Stop', icon: 'x', run: () => stop(host, item) }
          : { action: 'Calculate Size', icon: 'clock', run: () => calculate(host, item) },
      ],
    ],
  ];
};
export const properties = (item: Item, host: ToolHost): PropGroup | false => sizeGroup(item, host);
/* a repository that is cloned outside the data folder has no size here: where it is is said in its form */
export const repositoryProperties = (item: Item, host: ToolHost): PropGroup | false =>
  !detailsOf(host, item)?.outside && sizeGroup(item, host);
