/* The language of a graph query: its words are those of its grammar. */
import type { Language } from '../../language';
import { WORDS } from '../data-knowledge-graph/tools-query';

export const language: Language = {
  endings: ['.gql'],
  words: WORDS,
  anyCase: true,
  comment: /^(.*?)(\/\/.*)$/,
};
