import { calculate, detailsOf, sizeOf, sizeWords, stop, when } from '../../admin-repository/client/tools-facts';
import { type Item, type PropGroup, type PropRow } from '../../../../client/common/tool/kit';

export const sizeGroup = (item: Item): PropGroup => {
  const size = sizeOf(item);
  const counting = size?.state === 'counting';
  return [
    'Size on disk',
    [
      ['Size', sizeWords(size)],
      ...(size?.at ? [['Counted', when(size.at)] satisfies PropRow] : []),
      [
        '',
        counting
          ? { action: 'Stop', icon: 'x', run: () => stop(item) }
          : { action: 'Calculate Size', icon: 'clock', run: () => calculate(item) },
      ],
    ],
  ];
};
export const properties = (item: Item): PropGroup | false => sizeGroup(item);
/* a repository that is cloned outside the data folder has no size here: where it is is said in its form */
export const repositoryProperties = (item: Item): PropGroup | false => !detailsOf(item)?.outside && sizeGroup(item);
