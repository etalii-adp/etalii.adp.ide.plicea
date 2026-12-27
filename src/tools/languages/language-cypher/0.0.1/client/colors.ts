/* The colors of the Cypher files in the text editor, by the color schemes of IntelliJ IDEA (library-color-schemes). What a
   name is told by what stands around it: what only the language service knows of it is not. */
import { queryColors } from '../../../../libraries/library-language-query/0.0.1/client/public';
import { named } from '../tool';

export const colors = queryColors({
  name: named.name,
  key: 'CYPHER',
  has: [
    'KEYWORD',
    'FUNCTION',
    'IDENTIFIER',
    'NUMBER',
    'STRING',
    'LINE_COMMENT',
    'BLOCK_COMMENT',
    'PARENTHESES',
    'BRACKETS',
    'BRACES',
    'COMMA',
    'DOT',
    'SEMICOLON',
    'OPERATORS',
  ],
  own: [
    ['LABEL', 'Label of a node or type of a relationship', 'DEFAULT_CLASS_REFERENCE'],
    ['PARAMETER', 'Parameter', 'DEFAULT_PARAMETER'],
    ['PROPERTY_KEY', 'Property key', 'DEFAULT_INSTANCE_FIELD'],
  ],
  comment: /\/\/.*/,
  rules: [
    { match: /"(?:[^"\\]|\\[\s\S])*"?|'(?:[^'\\]|\\[\s\S])*'?/, as: 'STRING' },
    { match: /`[^`\n]*`?/, as: 'IDENTIFIER' },
    { match: /\$\w+/, as: 'PARAMETER' },
    { match: /(:)([A-Z]\w*)/, as: ['OPERATORS', 'LABEL'] },
    { match: /\b[A-Za-z_]\w*(?=\s*:(?!:|[A-Z]))/, as: 'PROPERTY_KEY' },
  ],
  anyCase: true,
  keywords:
    'all|and|any|as|asc|ascending|by|call|case|constraint|contains|create|delete|desc|descending|detach|distinct|drop|else|end|ends|exists|false|finish|for|foreach|if|in|index|is|limit|match|merge|none|not|null|offset|on|optional|or|order|remove|return|set|single|skip|starts|then|true|union|unique|unwind|use|using|when|where|with|xor|yield',
  sample: `/* who loses power
   when a substation fails */
MATCH (s:Substation {name: $substation})-[:SUPPLIES*1..3]->(c)
WHERE c.city = 'Utrecht' // the city alone
RETURN count(DISTINCT c) AS customers, s.name;`,
});
