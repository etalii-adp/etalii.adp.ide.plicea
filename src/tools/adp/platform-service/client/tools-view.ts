/* A platform service shows in the designer of form-based settings. */
import { host } from '../../../../client/common/tool/host';
import type { Tool } from '../../../../client/common/tool/kit';

export const view: Tool = (area, item) => host.tools.form(area, item);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'form'] as const;
