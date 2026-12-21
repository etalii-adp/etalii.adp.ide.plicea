/* What a repository takes on disk, as the Properties show it: of a repository, and, summed, of the workspace it is in
   (admin-workspace takes it through this tool's public face). It is made of a repository's facts alone, so it is this
   tool's, and the workspace tool depends on this one and never the other way. */
import { type Item, type PropGroup, type PropRow, type ToolHost } from '../../../../../core/client/common/tool/kit';
import { calculate, detailsOf, sizeOf, sizeWords, stop, when } from './facts';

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
          ? {
              action: 'Stop',
              icon: 'x',
              run: () => {
                stop(host, item);
              },
            }
          : {
              action: 'Calculate Size',
              icon: 'clock',
              run: () => {
                calculate(host, item);
              },
            },
      ],
    ],
  ];
};
/* a repository that is cloned outside the data folder has no size here: where it is is said in its form */
export const repositoryProperties = (item: Item, host: ToolHost): PropGroup | false =>
  !detailsOf(host, item)?.outside && sizeGroup(item, host);
