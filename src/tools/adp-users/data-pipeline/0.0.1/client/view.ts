import type { Tool } from '../../../../../core/client/common/tool/kit';
import { flow } from '../../../../base/library-designers/0.0.1/client/public';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';

export const view: Tool = flow({
  types: ['Source', 'Transform', 'Validate', 'Map', 'Sink'],
  /* the name of a step, with the link icon after it where it is linked with an item of another document */
  label: ItemLabel,
});

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
