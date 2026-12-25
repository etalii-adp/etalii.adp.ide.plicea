/* YAML, as the code editor highlights it: its keys and its comments marked. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.yaml', '.yml'],
  words: 'true|false|null',
  comment: /^(.*?)(?<!\S)(#.*)$/,
  keys: true,
};
