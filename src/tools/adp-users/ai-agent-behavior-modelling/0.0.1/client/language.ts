/* An agent behavior model, as the code editor highlights it: Markdown, prose with HTML's comments marked. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.behavior.md'],
  words: '',
  comment: /^(.*?)(<!--.*-->)$/,
  prose: true,
};
