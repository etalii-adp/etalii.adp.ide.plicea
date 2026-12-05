/* A data pipeline shows in the diagram of steps, with the steps that data goes through. */
import { flowTool } from '../../../common/ide/tools/flow';

export const view = flowTool(['Source', 'Transform', 'Validate', 'Map', 'Sink']);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
