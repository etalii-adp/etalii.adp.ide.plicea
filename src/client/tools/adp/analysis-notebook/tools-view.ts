import { language } from '../analysis-query/tools-language';
import { host } from '../../../common/tool/host';
import { toolBy, type Tool } from '../../../common/tool/kit';

export const view: Tool = toolBy(() => host.tools.code(language));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
