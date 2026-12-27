/* The colors of the GraphQL files in the text editor, by the color schemes of IntelliJ IDEA (library-color-schemes). What a
   name is told by what stands around it: what only the language service knows of it is not. */
import { queryColors } from '../../../../libraries/library-language-query/0.0.1/client/public';
import { named } from '../tool';

const DEFINES = 'query|mutation|subscription|fragment|schema|scalar|type|interface|union|enum|input|directive';

export const colors = queryColors({
  name: named.name,
  key: 'GRAPHQL',
  has: [
    'KEYWORD',
    'TYPE',
    'IDENTIFIER',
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
    ['DEFINITION', 'Name of an operation or a type', 'DEFAULT_FUNCTION_DECLARATION'],
    ['VARIABLE', 'Variable', 'DEFAULT_PARAMETER'],
    ['ARGUMENT', 'Argument, or field with its type', 'DEFAULT_INSTANCE_FIELD'],
    ['DIRECTIVE', 'Directive', 'DEFAULT_METADATA'],
    ['ENUM_VALUE', 'Enum value', 'DEFAULT_CONSTANT'],
    ['DESCRIPTION', 'Comments//Description', 'DEFAULT_DOC_COMMENT'],
  ],
  comment: /#.*/,
  rules: [
    { match: /"""(?:[^"]|"(?!""))*(?:""")?/, as: 'DESCRIPTION' },
    /* a text on a line of its own describes what follows it */
    { match: /(^[ \t]*)("(?:[^"\\\n]|\\.)*"(?=[ \t]*$))/, as: ['', 'DESCRIPTION'] },
    { match: /"(?:[^"\\\n]|\\.)*"?/, as: 'STRING' },
    { match: /\$\w+/, as: 'VARIABLE' },
    /* a definition begins at the start of a line; a field may have a name that is a keyword there */
    {
      match: new RegExp(`(?<=^(?:extend[ \\t]+)?)(${DEFINES})([ \\t]+)([A-Za-z_]\\w*)`),
      as: ['KEYWORD', '', 'DEFINITION'],
    },
    { match: new RegExp(`(?<=^(?:extend[ \\t]+)?)(?:${DEFINES}|extend)\\b`), as: 'KEYWORD' },
    { match: /(\.\.\.[ \t]*)(on)\b/, as: ['OPERATORS', 'KEYWORD'] },
    { match: /(\s)(on|implements)(?=\s+[A-Z|])/, as: ['', 'KEYWORD'] },
    { match: /(directive[ \t]+)?(@\w+)/, as: ['KEYWORD', 'DIRECTIVE'] },
    { match: /\b[A-Za-z_]\w*(?=\s*:)/, as: 'ARGUMENT' },
    { match: /\bID\b|\b[A-Z][A-Z0-9_]*[a-z]\w*/, as: 'TYPE' },
    { match: /\b[A-Z][A-Z0-9_]*\b/, as: 'ENUM_VALUE' },
    /* a field is a name also where something follows it in parentheses */
    { match: /\b(?!(?:true|false|null)\b)[a-z_]\w*/, as: 'IDENTIFIER' },
  ],
  keywords: 'true|false|null',
  sample: `"""
The outages of a region
"""
query OpenOutages($region: String) {
  # the newest first
  outages(region: $region, state: OPEN, tags: ["storm", "north"], first: 20) {
    id
    ... on Outage @include(if: true) { startedAt }
  }
}`,
});
