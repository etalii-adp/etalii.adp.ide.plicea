/* A release pipeline shows in the diagram of steps, with the steps of a release. */
import { flowTool } from '../../../common/ide/tools/flow';

export const view = flowTool(['Stage', 'Gate', 'Deploy', 'Test']);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
