/* The language of a graph query: its words are those of its grammar. */
import type { Language } from '../../../_client/language';
import { WORDS } from '../../library-graph-query/public';

export const language: Language = {
  endings: ['.gql'],
  words: WORDS,
  anyCase: true,
  comment: /^(.*?)(\/\/.*)$/,
};
