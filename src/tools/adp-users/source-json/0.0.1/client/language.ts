/* JSON, as the code editor highlights it: its keys, its texts and its numbers, and the three words it has. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.json'],
  words: 'true|false|null',
  /* JSON has no comments: nothing of a line is one */
  comment: /^(?!)$/,
};
