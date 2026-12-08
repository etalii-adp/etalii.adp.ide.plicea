/* The language of a graph query: its words are those of its grammar. */
import type { Language } from '../../../client/language';
import { WORDS } from '../../data-knowledge-graph/client/tools-query';

export const language: Language = {
  endings: ['.gql'],
  words: WORDS,
  anyCase: true,
  comment: /^(.*?)(\/\/.*)$/,
};
