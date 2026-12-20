/* A notebook as the code editor highlights its text (etalii.adp spec 123, FR-005): the JSON it is, its strings and
   numbers marked and true, false and null as its words. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.ipynb'],
  words: 'true|false|null',
  comment: /^(.*)()$/,
};
