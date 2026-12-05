/* An evaluation set shows in the designer of what is checked row by row: a row of it is a scenario. */
import { checkTool } from '../../../common/ide/tools/check';

export const view = checkTool('Scenario');

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table'] as const;
