/* A Claude project item's file, as the code editor highlights it: YAML, with its keys and comments marked. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.claude-project.yaml'],
  words: '',
  comment: /^([^#]*)(#.*)$/,
  keys: true,
};
