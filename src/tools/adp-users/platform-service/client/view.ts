/* A platform service shows in the designer of form-based settings. */
import type { Tool } from '../../../../core/client/common/tool/kit';
import { form } from '../../../base/library-designers/client/public';

export const view: Tool = form();

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'form'] as const;
