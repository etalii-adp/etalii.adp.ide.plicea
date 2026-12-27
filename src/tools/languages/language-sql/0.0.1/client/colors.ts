/* The colors of the SQL files in the text editor, by the color schemes of IntelliJ IDEA (library-color-schemes). What a
   name is told by what stands around it: what only the language service knows of it is not. */
import { queryColors } from '../../../../libraries/library-language-query/0.0.1/client/public';
import { named } from '../tool';

export const colors = queryColors({
  name: named.name,
  key: 'SQL',
  has: [
    'KEYWORD',
    'TYPE',
    'FUNCTION',
    'IDENTIFIER',
    'NUMBER',
    'STRING',
    'LINE_COMMENT',
    'BLOCK_COMMENT',
    'PARENTHESES',
    'BRACKETS',
    'COMMA',
    'DOT',
    'SEMICOLON',
    'OPERATORS',
  ],
  own: [['PARAMETER', 'Parameter', 'DEFAULT_PARAMETER']],
  comment: /--.*/,
  rules: [
    { match: /'(?:[^']|'')*'?/, as: 'STRING' },
    /* a name in quotes, as the dialects write one */
    { match: /"[^"\n]*"?|`[^`\n]*`?/, as: 'IDENTIFIER' },
    { match: /(?<![:\w]):[A-Za-z_]\w*|\$\d+|\$\{[^}\n]*\}/, as: 'PARAMETER' },
  ],
  anyCase: true,
  keywords:
    'add|all|alter|analyze|and|any|array|as|asc|begin|between|by|cascade|case|check|column|commit|constraint|create|cross|cube|current|database|default|delete|desc|describe|distinct|drop|else|end|escape|except|exists|explain|external|false|fetch|filter|first|following|foreign|from|full|function|grant|group|grouping|having|if|ilike|in|index|inner|insert|intersect|interval|into|is|join|key|last|lateral|left|like|limit|merge|natural|not|null|nulls|offset|on|only|or|order|outer|over|overwrite|partition|partitioned|preceding|primary|procedure|qualify|range|recursive|references|rename|replace|returning|revoke|right|rollback|rollup|row|rows|schema|select|set|sets|show|some|table|temporary|then|to|trigger|true|truncate|unbounded|union|unique|unnest|update|use|using|values|view|when|where|window|with',
  types:
    'bigint|binary|bit|blob|boolean|bytea|char|character|clob|date|datetime|decimal|double|float|integer|int|jsonb|json|numeric|precision|real|serial|smallint|string|text|time|timestamp|timestamptz|tinyint|uuid|varchar|varying',
  sample: `/* the load
   of a region */
create view peak as
select f.code, cast(max(r.load_kw) as numeric) as "peak kw"
from meter_readings r -- of a day
where r.region = :region and r.tags[1] = 'north'
limit 20;`,
});
