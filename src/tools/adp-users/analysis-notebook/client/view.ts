import { language } from '../../analysis-query/client/public';
import type { Tool } from '../../../../core/client/common/tool/kit';
import { code } from '../../../base/library-designers/client/public';

export const view: Tool = code({ language: language });

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
