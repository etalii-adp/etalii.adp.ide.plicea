import type { Tool } from '../../../../../core/client/common/tool/kit';
import { code } from '../../../../base/library-designers/0.0.1/client/public';
import { language } from './language';

export const view: Tool = code({ language });

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
