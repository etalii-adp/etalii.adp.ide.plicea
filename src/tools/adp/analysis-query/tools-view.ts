/* A query shows in the code editor, in the language of queries whatever its file is called. */
import { codeTool } from '../../../common/ide/tools/code';
import { language } from './tools-language';

export const view = codeTool(language);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text'] as const;
