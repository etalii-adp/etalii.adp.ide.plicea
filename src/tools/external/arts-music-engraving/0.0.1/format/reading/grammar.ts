/* The grammar of LilyPond's language (etalii.adp spec 120, research R1), written for Lark and read by @etalii/lark as
   LALR(1) over the tokens of lexer.ts. It says how the signs nest: groups of music in braces, music at once between
   << and >>, the notes of a chord between < and >, and a markup from its \markup to where its arguments end. What a
   sign means, a note, a command and its arguments, a name given a value, is said by read.ts, as it is in LilyPond, whose
   own grammar needs the signatures of its functions to say where an argument ends.

   The parser is made the first time a text is read, and once. */
import { Lark, Tree, type Node } from '@etalii/lark';
import { lexLily } from './lex-lily';
import { TOKENS } from './lexer';
import { present } from '../../../../../../core/platform/present';

export const GRAMMAR = String.raw`
start: items?
items: items _item
     | _item
_item: brace
     | simultaneous
     | chord
     | markup
     | COMMAND | CMDSYM | VOICESEP | SCHEME | STRING | WORD | LYRIC | MWORD | NUMBER | ARTIC | DIR | SIGN
brace: LBRACE items? RBRACE
simultaneous: LSIM items? RSIM
chord: LCHORD items? RCHORD
markup: MARKUP items? MEND
%declare ${TOKENS.join(' ')}
`;

let parser: Lark | undefined;
/* the parser of the grammar, made once */
export const lilyParser = (): Lark =>
  (parser ??= new Lark(GRAMMAR, { parser: 'lalr', lexer: { lex: text => lexLily(text) }, propagatePositions: true }));

/* the tree of a text; what is wrong with it is thrown with its line and column */
export const parseLily = (text: string): Tree => flattened(lilyParser().parse(text));

/* The items of a group are a rule of their own, each one the items before it and the next, rather than \_item*: Lark
   gathers the items of a repeated rule that is inlined by copying all that were gathered before at every one, which
   takes a time growing as the square of the items of a group, and a group of music holds thousands. The items are put
   back in their group here, in a time growing as they do. */
function flattened(tree: Tree): Tree {
  const open: Tree[] = [tree];
  for (let next = open.pop(); next; next = open.pop()) {
    const children: Node[] = [];
    for (const child of next.children) {
      if (child instanceof Tree && child.data === 'items') {
        children.push(...itemsOf(child));
      } else {
        children.push(child);
      }
    }
    next.children = children;
    for (const child of children) {
      if (child instanceof Tree) {
        open.push(child);
      }
    }
  }
  return tree;
}
function itemsOf(items: Tree): Node[] {
  const out: Node[] = [];
  let at: Node = items;
  while (at instanceof Tree && at.data === 'items') {
    out.push(...at.children.slice(1).reverse());
    if (at.children.length === 1) {
      out.push(present(at.children[0], 'at.children[0]'));
      break;
    }
    at = present(at.children[0], 'at.children[0]');
  }
  return out.reverse();
}
