import { host } from '../../../../client/common/tool/host';
import { toolBy, type Tool } from '../../../../client/common/tool/kit';

export const view: Tool = toolBy(() => host.tools.flow(['Source', 'Transform', 'Validate', 'Map', 'Sink']));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
