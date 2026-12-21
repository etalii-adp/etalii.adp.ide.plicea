/* A language of the tools whose grammar is written for Lark and read by @etalii/lark, as LALR(1). The parser is
   loaded when a tool first needs it, so a page that asks nothing does not carry it. What is wrong with a text is said
   in words for the person who wrote it, with where it is. */
import type { Lark, Node, Tree } from '@etalii/lark';

/* what is wrong with a text, in words for the person who wrote it */
export class QueryError extends Error {}

/* the parts of what was read: a tree, the text of a word, and the trees under a tree */
export const isTree = (node: Node | undefined): node is Tree => !!node && 'data' in node;
export const word = (node: Node | undefined): string | undefined => (node && !isTree(node) ? node.value : undefined);
export const trees = (tree: Tree): Tree[] => tree.children.filter(isTree);

export interface Reader {
  /* loads the parser; ready() says whether it is there */
  loaded: () => Promise<void>;
  ready: () => boolean;
  /* reads a text; what is wrong with it is thrown as a QueryError that says where */
  read: (text: string) => Tree;
}
/* The reader of a language. says is what it is called in a sentence, as "The query", and empty what a text that says
   nothing is told. */
export function reader(grammar: string, says: string, empty: string): Reader {
  let parser: Lark | undefined;
  let loading: Promise<void> | undefined;
  return {
    loaded: () =>
      (loading ??= import('@etalii/lark').then(({ Lark }) => {
        parser = new Lark(grammar, { parser: 'lalr', maybePlaceholders: true });
      })),
    ready: () => !!parser,
    read: text => {
      if (!parser) {
        throw new QueryError('The language of queries is still on its way.');
      }
      try {
        return parser.parse(text);
      } catch (error) {
        const at = error as { line?: number; column?: number; token?: { type: string; value: string } };
        if (at.line === undefined) {
          throw error;
        }
        const where = `Line ${at.line}, column ${at.column}`;
        if (!at.token) {
          throw new QueryError(`${where}: this is not a sign of the language.`);
        }
        throw new QueryError(
          at.token.type === '$END'
            ? text.trim()
              ? `${says} ends before it is complete.`
              : empty
            : `${where}: ${JSON.stringify(at.token.value)} is not expected here.`,
        );
      }
    },
  };
}
