/* PromQL, as the code editor highlights it. */
import type { Language } from '../../../../../core/platform/client/language';

export const language: Language = {
  endings: ['.promql'],
  words:
    'sum|min|max|avg|count|stddev|stdvar|topk|bottomk|quantile|count_values|group|by|without|on|ignoring|group_left|group_right|offset|bool|and|or|unless|rate|irate|increase|delta|histogram_quantile|absent',
  comment: /^(.*?)(?<!\S)(#.*)$/,
};
