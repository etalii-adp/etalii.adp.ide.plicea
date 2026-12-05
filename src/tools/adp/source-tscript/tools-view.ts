/* A TypeScript file shows in the code editor, in the language of the name it has on disk. */
import { codeTool } from '../../../common/ide/tools/code';

export const view = codeTool();

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
