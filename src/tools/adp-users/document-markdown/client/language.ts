/* Markdown, as the code editor highlights it: prose, with HTML's comments marked. */
import type { Language } from '../../../_client/language';

export const language: Language = {
  endings: ['.md'],
  words: '',
  comment: /^(.*?)(<!--.*-->)$/,
  prose: true,
};
