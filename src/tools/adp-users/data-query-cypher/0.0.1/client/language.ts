/* Cypher, as the code editor highlights it. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.cypher', '.cyp'],
  words:
    'match|optional|where|return|with|unwind|create|merge|delete|detach|set|remove|foreach|call|yield|union|all|distinct|order by|skip|limit|as|asc|desc|and|or|xor|not|in|starts|ends|contains|is|null|true|false|case|when|then|else|end|on|using|count|collect',
  anyCase: true,
  comment: /^(.*?)(?<!\S)(\/\/.*)$/,
};
