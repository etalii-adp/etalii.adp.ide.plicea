/* The grammar of LilyPond's language (etalii.adp spec 120, research R1), written for Lark and read by @etalii/lark as
   LALR(1) over the tokens of lexer.ts. It says how the signs nest: groups of music in braces, music at once between
   << and >>, the notes of a chord between < and >, and a markup from its \markup to where its arguments end. What a
   sign means, a note, a command and its arguments, a name given a value, is said by read.ts, as it is in LilyPond, whose
   own grammar needs the signatures of its functions to say where an argument ends.

   The parser is made the first time a text is read, and once. */
import { Lark, type Tree } from '@etalii/lark';
import { lexLily, TOKENS } from './lexer';

export const GRAMMAR = String.raw`
start: _item*
_item: brace
     | simultaneous
     | chord
     | markup
     | COMMAND | CMDSYM | VOICESEP | SCHEME | STRING | WORD | LYRIC | MWORD | NUMBER | ARTIC | DIR | SIGN
brace: LBRACE _item* RBRACE
simultaneous: LSIM _item* RSIM
chord: LCHORD _item* RCHORD
markup: MARKUP _item* MEND
%declare ${TOKENS.join(' ')}
`;

let parser: Lark | undefined;
/* the parser of the grammar, made once */
export const lilyParser = (): Lark =>
  (parser ??= new Lark(GRAMMAR, { parser: 'lalr', lexer: { lex: text => lexLily(text) }, propagatePositions: true }));

/* the tree of a text; what is wrong with it is thrown with its line and column */
export const parseLily = (text: string): Tree => lilyParser().parse(text);
