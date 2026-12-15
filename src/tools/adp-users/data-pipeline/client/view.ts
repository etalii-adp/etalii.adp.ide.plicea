import type { Tool } from '../../../../core/client/common/tool/kit';
import { flow } from '../../../base/library-designers/client/public';

export const view: Tool = flow({ types: ['Source', 'Transform', 'Validate', 'Map', 'Sink'] });

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
