/* The colors of the SPARQL files in the text editor, by the color schemes of IntelliJ IDEA (library-color-schemes). What a
   name is told by what stands around it: what only the language service knows of it is not. */
import { queryColors } from '../../../../libraries/library-language-query/0.0.1/client/public';
import { named } from '../tool';

export const colors = queryColors({
  name: named.name,
  key: 'SPARQL',
  has: [
    'KEYWORD',
    'FUNCTION',
    'IDENTIFIER',
    'NUMBER',
    'STRING',
    'LINE_COMMENT',
    'PARENTHESES',
    'BRACKETS',
    'BRACES',
    'COMMA',
    'DOT',
    'SEMICOLON',
    'OPERATORS',
  ],
  own: [
    ['VARIABLE', 'Variable', 'DEFAULT_LOCAL_VARIABLE'],
    ['IRI', 'Names//IRI', 'DEFAULT_STRING'],
    ['PREFIX', 'Names//Prefix', 'DEFAULT_CLASS_REFERENCE'],
    ['LANGUAGE_TAG', 'Language of a text', 'DEFAULT_METADATA'],
  ],
  comment: /#.*/,
  rules: [
    { match: /<[^\s<>"{}|^`\\]*>/, as: 'IRI' },
    { match: /"""(?:[^"\\]|\\[\s\S]|"(?!""))*(?:""")?|'''(?:[^'\\]|\\[\s\S]|'(?!''))*(?:''')?/, as: 'STRING' },
    { match: /"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?/, as: 'STRING' },
    { match: /[?$]\w+/, as: 'VARIABLE' },
    { match: /@[A-Za-z]+(?:-[A-Za-z0-9]+)*/, as: 'LANGUAGE_TAG' },
    { match: /((?<![\w-])(?:[A-Za-z_][\w-]*)?:)([A-Za-z_][\w-]*)?/, as: ['PREFIX', 'IDENTIFIER'] },
    /* the short form of rdf:type, which is written small alone */
    { match: /(?<![\w-])a(?![\w-])/, as: 'KEYWORD' },
  ],
  anyCase: true,
  keywords:
    'add|all|as|ask|asc|base|bind|by|clear|construct|copy|create|data|default|delete|desc|describe|distinct|drop|exists|false|filter|from|graph|group|having|in|insert|into|limit|load|minus|move|named|not|offset|optional|order|prefix|reduced|select|separator|service|silent|true|undef|union|using|values|where|with',
  sample: `# what carries too much
PREFIX atlas: <https://atlas.example/ontology#>

SELECT ?name (MAX(?load) AS ?peak)
WHERE {
  ?transformer a atlas:Transformer ;
    atlas:feeds [ atlas:code ?code ] .
  FILTER (?load > 400 && ?code IN ("F1"@en, count))
}`,
});
