/* The grammar of a cascading dependency graph's file (project-format.md, section 17), written for Lark and read by
   @etalii/lark as LALR(1). The file is YAML in the one layout the tool writes: every line is whole by itself, a key
   with its value (`name: "Power grid"`), a key that a list follows (`elements:`), or one entry of that list in flow
   style (`  - { id: a1, name: "Supply", x: 80, y: 60, knockout: 75 }`). Blank lines, the space before and between the
   parts of a line and comments (`# ...`) say nothing. A text is a plain word, or between double quotes with the
   escapes of JSON, or between single quotes with '' for a quote.

   The grammar says what a line is made of; which keys a line may have, what a key's value is and which list an entry
   belongs to are said by the reader (disk.ts), with the line where it is not so. The parser is made the first time a
   file is read, and once. */
import { Lark } from '@etalii/lark';

export const GRAMMAR = String.raw`
start: _line*
_line: _NL
     | line _NL
?line: KEY ":" [value]          -> pair
     | "-" mapping              -> entry
mapping: "{" [field ("," field)*] "}"
field: KEY ":" value
?value: STRING                  -> quoted
      | PLAIN                   -> plain
KEY: /[A-Za-z_][A-Za-z0-9_]*/
STRING: /"(?:[^"\\\n]|\\.)*"/ | /'(?:[^'\n]|'')*'/
PLAIN: /-?[^\s,{}\[\]"'#:\-](?:[^\n,{}\[\]"'#:]*[^\s,{}\[\]"'#:])?/
COMMENT: /#[^\n]*/
_NL: /\r?\n/
%ignore /[ \t]+/
%ignore COMMENT
`;

let parser: Lark | undefined;
/* the parser of the grammar, made once */
export const cascadingParser = (): Lark => (parser ??= new Lark(GRAMMAR, { parser: 'lalr', maybePlaceholders: true }));
