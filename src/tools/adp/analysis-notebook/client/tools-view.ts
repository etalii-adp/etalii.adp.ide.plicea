import { language } from '../../analysis-query/client/tools-language';
import { host } from '../../../../client/common/tool/host';
import { toolBy, type Tool } from '../../../../client/common/tool/kit';

export const view: Tool = toolBy(() => host.tools.code(language));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
