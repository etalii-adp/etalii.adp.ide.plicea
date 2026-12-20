import type { Tool } from '../../../../../core/client/common/tool/kit';
import { check } from '../../../../base/library-designers/0.0.1/client/public';

export const view: Tool = check({ column: 'Rule or step' });

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table'] as const;
