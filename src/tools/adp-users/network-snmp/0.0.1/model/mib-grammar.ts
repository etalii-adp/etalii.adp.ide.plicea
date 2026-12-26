/* The grammar of a MIB file, written for Lark and read by @etalii/lark as LALR(1). A MIB file is ASN.1, whose macros let
   every module add a syntax of its own, so that no grammar of a fixed size reads all of it. What the tool needs has one
   shape everywhere: names, numbers and texts, some of them between brackets, and `::=` between what is defined and what
   it is. The grammar says that much, and mib-read.ts takes the definitions out of it. */
import { Lark } from '@etalii/lark';

export const GRAMMAR = String.raw`
start: _one*
_one: braces | parens | WORD | NUMBER | STRING | OCTETS | ASSIGN | OTHER
braces: "{" _one* "}"
parens: "(" _one* ")"
ASSIGN.3: "::="
COMMENT.3: /--[^\n]*/
WORD: /[A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*/
NUMBER.2: /-?[0-9]+/
STRING: /"[^"]*"/
OCTETS: /'[0-9A-Fa-f\s]*'[HhBb]/
OTHER: /[^\sA-Za-z0-9"'{}()]/
%ignore /\s+/
%ignore COMMENT
`;

let parser: Lark | undefined;
/** The parser of the grammar, made the first time a MIB file is read, and once. */
export const mibParser = (): Lark => (parser ??= new Lark(GRAMMAR, { parser: 'lalr' }));
