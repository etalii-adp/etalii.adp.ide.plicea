/* CSS, as the code editor highlights it: its comments marked, where one is on a line of its own or ends a line. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.css'],
  words: 'important|inherit|initial|unset|none|auto',
  comment: /^(.*?)(\/\*.*\*\/)\s*$/,
};
