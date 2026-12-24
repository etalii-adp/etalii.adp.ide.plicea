/* A workflow of GitHub Actions, as the code editor highlights it: YAML, with its keys and comments marked. */
import type { Language } from '../../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.yml'],
  words: '',
  comment: /^(.*?)(?<!\S)(#.*)$/,
  keys: true,
};
