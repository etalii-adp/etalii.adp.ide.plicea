/* The language of a graph query: its words are those of its grammar. */
import type { Language } from '../../../../../core/platform/client/language';
import { WORDS } from '../../../../libraries/library-graph-query/0.0.1/public';

export const language: Language = {
  endings: ['.gql'],
  words: WORDS,
  anyCase: true,
  comment: /^((?:[^/]|\/(?!\/))*)(\/\/.*)$/,
};
