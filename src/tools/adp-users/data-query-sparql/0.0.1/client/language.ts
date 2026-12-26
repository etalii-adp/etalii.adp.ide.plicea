/* SPARQL, as the code editor highlights it. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.rq', '.sparql'],
  words:
    'prefix|base|select|distinct|reduced|construct|describe|ask|from|named|where|optional|minus|union|graph|service|filter|bind|values|as|a|not|in|exists|group by|order by|having|limit|offset|asc|desc|count|sum|min|max|avg|sample|insert|delete|data|true|false',
  anyCase: true,
  comment: /^(.*?)(?<!\S)(#.*)$/,
};
