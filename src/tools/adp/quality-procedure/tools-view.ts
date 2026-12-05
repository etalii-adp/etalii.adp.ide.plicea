/* A validation procedure shows in the designer of what is checked row by row: a row of it is a rule or a step. */
import { checkTool } from '../../../common/ide/tools/check';

export const view = checkTool('Rule or step');

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table'] as const;
