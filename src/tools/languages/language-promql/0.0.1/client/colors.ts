/* The colors of the PromQL files in the text editor, by the color schemes of IntelliJ IDEA (library-color-schemes). What a
   name is told by what stands around it: what only the language service knows of it is not. */
import { queryColors, wordRule } from '../../../../libraries/library-language-query/0.0.1/client/public';
import { named } from '../tool';

const KEYWORDS =
  'and|avg|bool|bottomk|by|count|count_values|end|group|group_left|group_right|ignoring|inf|limitk|limit_ratio|max|min|nan|offset|on|or|quantile|start|stddev|stdvar|sum|topk|unless|without';

export const colors = queryColors({
  name: named.name,
  key: 'PROMQL',
  has: [
    'KEYWORD',
    'FUNCTION',
    'NUMBER',
    'STRING',
    'LINE_COMMENT',
    'PARENTHESES',
    'BRACKETS',
    'BRACES',
    'COMMA',
    'OPERATORS',
  ],
  own: [
    ['METRIC', 'Metric, or label of a group', 'DEFAULT_IDENTIFIER'],
    ['LABEL', 'Label that is matched', 'DEFAULT_ATTRIBUTE'],
  ],
  comment: /#.*/,
  rules: [
    { match: /"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`[^`]*`?/, as: 'STRING' },
    { match: /\b[A-Za-z_]\w*(?=\s*(?:=~|!~|!=|=)\s*["'`])/, as: 'LABEL' },
    /* a duration may be of several units, as 1h30m */
    { match: /(?<![\w.])(?:\d+(?:ms|[smhdwy]))+/, as: 'NUMBER' },
    wordRule(KEYWORDS, 'KEYWORD', true),
    /* the name of a recorded metric holds colons */
    { match: /(?<![\w:])[A-Za-z_:][\w:]*(?!\s*\(|[\w:])/, as: 'METRIC' },
  ],
  anyCase: true,
  keywords: KEYWORDS,
  sample: `# the share of requests that failed
sum by (route) (rate(gateway_requests_total{status=~"5.."}[5m]))
/ ignoring(job, zone) count(up) > 0.01`,
});
