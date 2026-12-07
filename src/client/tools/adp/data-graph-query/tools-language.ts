/* The language of a graph query: its words are those of its grammar. */
import type { Language } from '../../language';
import { WORDS } from '../../../common/tool/kit';

export const language: Language = {
  endings: ['.gql'],
  words: WORDS,
  anyCase: true,
  comment: /^(.*?)(\/\/.*)$/,
};
