/* The colors of the KQL files in the text editor, by the color schemes of IntelliJ IDEA (library-color-schemes). What a
   name is told by what stands around it: what only the language service knows of it is not. */
import { queryColors } from '../../../../libraries/library-language-query/0.0.1/client/public';
import { named } from '../tool';

export const colors = queryColors({
  name: named.name,
  key: 'KQL',
  has: [
    'KEYWORD',
    'TYPE',
    'FUNCTION',
    'IDENTIFIER',
    'NUMBER',
    'STRING',
    'LINE_COMMENT',
    'PARENTHESES',
    'BRACKETS',
    'COMMA',
    'DOT',
    'SEMICOLON',
    'OPERATORS',
  ],
  own: [['COMMAND', 'Management command', 'DEFAULT_METADATA']],
  comment: /\/\/.*/,
  rules: [
    { match: /[hH]?@"[^"\n]*"?|[hH]?@'[^'\n]*'?/, as: 'STRING' },
    { match: /"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?/, as: 'STRING' },
    { match: /^\.[a-z][a-z-]*/, as: 'COMMAND' },
  ],
  keywords:
    'and|as|asc|between|by|contains|contains_cs|consume|count|datatable|desc|distinct|endswith|evaluate|extend|externaldata|facet|false|find|first|fork|from|getschema|has|has_all|has_any|has_cs|hint|in|invoke|join|kind|last|let|limit|lookup|make-graph|make-series|matches|materialize|mv-apply|mv-expand|nulls|null|of|on|or|order|parse|parse-kv|parse-where|partition|print|project|project-away|project-keep|project-rename|project-reorder|range|reduce|regex|render|sample|sample-distinct|scan|search|serialize|set|sort|startswith|step|summarize|table|tables|take|to|top|top-nested|toscalar|true|typeof|union|where|with',
  types: 'bool|boolean|datetime|date|decimal|double|dynamic|guid|int|long|real|string|timespan|time',
  sample: `// the late pipelines
.show tables;
let Slow = datatable(Pipeline: string, Delay: real)["bronze", 1.5];
IngestionLog
| where Timestamp > ago(1d) and Tags.kind has "late"
| project-away Rows`,
});
