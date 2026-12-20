/* The language of a query. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.sql'],
  words:
    'select|from|where|group by|order by|left join|join|on|as|and|or|not|null|is|sum|max|count|desc|with|having|interval|limit|import|def|return',
  anyCase: true,
  comment: /^(.*?)((?:--|#|\/\/) .*|#$)$/,
  keys: true,
};
