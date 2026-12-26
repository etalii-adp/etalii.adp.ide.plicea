/* SQL, as the code editor highlights it. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.sql'],
  words:
    'select|from|where|group by|order by|left join|inner join|join|on|using|as|and|or|not|null|is|in|like|between|exists|distinct|union|all|case|when|then|else|end|insert|into|values|update|set|delete|create|table|view|sum|max|min|avg|count|asc|desc|with|having|interval|limit|offset|over|partition by',
  anyCase: true,
  comment: /^(.*?)(?<!\S)(--.*)$/,
};
