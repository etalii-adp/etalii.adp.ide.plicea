/* KQL, as the code editor highlights it. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.kql', '.csl'],
  words:
    'let|where|extend|project|project-away|project-rename|summarize|by|join|kind|on|union|order|sort|asc|desc|take|limit|top|count|distinct|render|parse|evaluate|make-series|mv-expand|datatable|print|has|contains|startswith|endswith|in|between|and|or|not|ago|now|bin|true|false|null',
  comment: /^(.*?)(?<!\S)(\/\/.*)$/,
};
