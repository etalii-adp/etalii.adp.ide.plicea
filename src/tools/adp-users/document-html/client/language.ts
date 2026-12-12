/* HTML, as the code editor highlights it: its comments marked, and the rest as prose with its tags. */
import type { Language } from '../../../_client/language';

export const language: Language = {
  endings: ['.html', '.htm'],
  words: '',
  comment: /^(.*?)(<!--.*-->)$/,
  prose: true,
};
