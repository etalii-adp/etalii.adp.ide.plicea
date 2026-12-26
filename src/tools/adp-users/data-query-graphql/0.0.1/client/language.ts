/* GraphQL, as the code editor highlights it. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.graphql', '.graphqls'],
  words:
    'query|mutation|subscription|fragment|on|type|interface|union|enum|input|scalar|schema|directive|extend|implements|repeatable|true|false|null',
  comment: /^(.*?)(?<!\S)(#.*)$/,
};
