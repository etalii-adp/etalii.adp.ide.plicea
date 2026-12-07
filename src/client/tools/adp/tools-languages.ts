/* The languages the code editor highlights a text as: each from the folder of the tool of its files. A file is of the
   language its name ends as. */
import type { Language } from '../language';
import { language as query } from './analysis-query/tools-language';
import { language as graphquery } from './data-graph-query/tools-language';
import { language as markdown } from './document-markdown/tools-language';
import { language as html } from './document-html/tools-language';
import { language as csharp } from './source-csharp/tools-language';
import { language as python } from './source-python/tools-language';
import { language as typescript } from './source-tscript/tools-language';

export const LANGUAGES: readonly Language[] = [query, graphquery, markdown, html, csharp, python, typescript];
