/* What the Properties say of a workspace and of a repository beside what they say of every item: what it takes on
   disk, with when that was counted, and what counts it or stops the count. */
import type { Item, PropGroup, PropRow } from '../../../common/ide/types';
import { calculate, detailsOf, sizeOf, sizeWords, stop, when } from '../admin-repository/tools-facts';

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
