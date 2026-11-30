/* A query shows in the code editor, in the language of queries whatever its file is called. */
import { codeTool } from '../../../ide/tools/code';
import { language } from './tools-language';

export const view = codeTool(language);
