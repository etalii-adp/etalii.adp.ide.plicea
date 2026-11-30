/* A notebook shows in the code editor, in the language of queries. */
import { codeTool } from '../../../ide/tools/code';
import { language } from '../analysis-query/tools-language';

export const view = codeTool(language);
