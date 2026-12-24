/* What the languages add to the page (etalii.adp spec 126, contracts/page-language.md): the code editor tells the text
   of the file it shows, which the language's service is told, and the status bar says how the language of the shown
   file is (PageLanguage). The page starts it with what it reaches of the page (reach.ts). It draws no window. */
import type { PagePart } from '../../../../../core/client/common/tool/kit';
import { reachOf } from './reach';
import { language } from './state';

export const part: PagePart = {
  start: reachOf,
  language,
};
